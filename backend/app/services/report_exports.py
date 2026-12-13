import html
import io
import os
import shutil
import subprocess
import tempfile
import zipfile
from pathlib import Path
from xml.sax.saxutils import escape

from fastapi import HTTPException

from app.models import WorkReport


def _safe_filename(report: WorkReport, extension: str) -> str:
    stem = "".join(
        character if character.isalnum() or character in {"-", "_"} else "-"
        for character in report.title
    ).strip("-")
    return f"{stem[:80] or 'research-report'}.{extension}"


def export_markdown(report: WorkReport) -> tuple[bytes, str, str]:
    return (
        report.body_markdown.encode("utf-8"),
        "text/markdown; charset=utf-8",
        _safe_filename(report, "md"),
    )


def _markdown_paragraphs(markdown: str) -> list[tuple[str, str]]:
    paragraphs: list[tuple[str, str]] = []
    for raw_line in markdown.splitlines():
        line = raw_line.rstrip()
        if not line:
            paragraphs.append(("empty", ""))
        elif line.startswith("### "):
            paragraphs.append(("h3", line[4:]))
        elif line.startswith("## "):
            paragraphs.append(("h2", line[3:]))
        elif line.startswith("# "):
            paragraphs.append(("h1", line[2:]))
        elif line.startswith("- "):
            paragraphs.append(("bullet", line[2:]))
        else:
            paragraphs.append(("body", line))
    return paragraphs


def export_docx(report: WorkReport) -> tuple[bytes, str, str]:
    style_map = {
        "h1": ("Title", "34"),
        "h2": ("Heading1", "28"),
        "h3": ("Heading2", "24"),
        "body": ("Normal", "21"),
        "bullet": ("Normal", "21"),
    }
    body_parts: list[str] = []
    for kind, text in _markdown_paragraphs(report.body_markdown):
        if kind == "empty":
            body_parts.append("<w:p/>")
            continue
        style, size = style_map.get(kind, style_map["body"])
        prefix = "• " if kind == "bullet" else ""
        body_parts.append(
            "<w:p>"
            f'<w:pPr><w:pStyle w:val="{style}"/></w:pPr>'
            "<w:r><w:rPr>"
            f'<w:rFonts w:ascii="Aptos" w:eastAsia="Microsoft YaHei"/>'
            f'<w:sz w:val="{size}"/>'
            "</w:rPr>"
            f"<w:t xml:space=\"preserve\">{escape(prefix + text)}</w:t>"
            "</w:r></w:p>"
        )
    document_xml = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
        "<w:body>"
        + "".join(body_parts)
        + "<w:sectPr><w:pgSz w:w=\"11906\" w:h=\"16838\"/>"
        "<w:pgMar w:top=\"1440\" w:right=\"1440\" w:bottom=\"1440\" w:left=\"1440\"/>"
        "</w:sectPr></w:body></w:document>"
    )
    styles_xml = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
        '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>'
        '<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/></w:style>'
        '<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/></w:style>'
        '<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/></w:style>'
        "</w:styles>"
    )
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as archive:
        archive.writestr(
            "[Content_Types].xml",
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
            '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
            '<Default Extension="xml" ContentType="application/xml"/>'
            '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'
            '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>'
            "</Types>",
        )
        archive.writestr(
            "_rels/.rels",
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>'
            "</Relationships>",
        )
        archive.writestr(
            "word/_rels/document.xml.rels",
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'
            "</Relationships>",
        )
        archive.writestr("word/document.xml", document_xml)
        archive.writestr("word/styles.xml", styles_xml)
    return (
        buffer.getvalue(),
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        _safe_filename(report, "docx"),
    )


def _browser_path() -> Path | None:
    candidates = [
        Path(os.environ.get("PROGRAMFILES", "")) / "Microsoft" / "Edge" / "Application" / "msedge.exe",
        Path(os.environ.get("PROGRAMFILES(X86)", "")) / "Microsoft" / "Edge" / "Application" / "msedge.exe",
        Path(os.environ.get("PROGRAMFILES", "")) / "Google" / "Chrome" / "Application" / "chrome.exe",
        Path(os.environ.get("LOCALAPPDATA", "")) / "Google" / "Chrome" / "Application" / "chrome.exe",
    ]
    return next((path for path in candidates if path.is_file()), None)


def _html_body(markdown: str) -> str:
    parts: list[str] = []
    for kind, text in _markdown_paragraphs(markdown):
        if kind == "empty":
            parts.append("<div class='spacer'></div>")
        elif kind in {"h1", "h2", "h3"}:
            parts.append(f"<{kind}>{html.escape(text)}</{kind}>")
        elif kind == "bullet":
            parts.append(f"<div class='bullet'>• {html.escape(text)}</div>")
        else:
            parts.append(f"<p>{html.escape(text)}</p>")
    return "".join(parts)


def export_pdf(report: WorkReport) -> tuple[bytes, str, str]:
    browser = _browser_path()
    if browser is None:
        raise HTTPException(
            status_code=503,
            detail={
                "detail": "PDF export requires Microsoft Edge or Google Chrome",
                "code": "PDF_EXPORTER_UNAVAILABLE",
            },
        )
    with tempfile.TemporaryDirectory(prefix="research-atelier-report-") as temp_dir:
        temp = Path(temp_dir)
        html_path = temp / "report.html"
        pdf_path = temp / "report.pdf"
        html_path.write_text(
            "<!doctype html><html><head><meta charset='utf-8'><style>"
            "@page{size:A4;margin:20mm}body{font-family:'Microsoft YaHei','Segoe UI',sans-serif;"
            "font-size:11pt;line-height:1.65;color:#1f2937}h1{font-size:22pt;margin:0 0 16px}"
            "h2{font-size:15pt;margin:22px 0 8px;border-bottom:1px solid #d8dee9;padding-bottom:5px}"
            "h3{font-size:12pt;margin:16px 0 6px}p{margin:5px 0;white-space:pre-wrap}"
            ".bullet{margin:3px 0 3px 12px}.spacer{height:7px}</style></head><body>"
            + _html_body(report.body_markdown)
            + "</body></html>",
            encoding="utf-8",
        )
        process = subprocess.run(
            [
                str(browser),
                "--headless=new",
                "--disable-gpu",
                "--no-pdf-header-footer",
                f"--print-to-pdf={pdf_path}",
                html_path.resolve().as_uri(),
            ],
            capture_output=True,
            timeout=60,
            check=False,
        )
        if process.returncode != 0 or not pdf_path.is_file():
            raise HTTPException(
                status_code=503,
                detail={
                    "detail": "The local browser could not render the PDF",
                    "code": "PDF_EXPORT_FAILED",
                },
            )
        return (
            pdf_path.read_bytes(),
            "application/pdf",
            _safe_filename(report, "pdf"),
        )


def export_report(report: WorkReport, export_format: str) -> tuple[bytes, str, str]:
    if export_format == "markdown":
        return export_markdown(report)
    if export_format == "docx":
        return export_docx(report)
    if export_format == "pdf":
        return export_pdf(report)
    raise HTTPException(
        status_code=422,
        detail={"detail": "Unsupported export format", "code": "REPORT_FORMAT_INVALID"},
    )
