import { ArrowLeft, SearchX } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export function NotFoundPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <Card className="flex min-h-[520px] flex-col items-center justify-center p-8 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-soft text-primary">
        <SearchX className="h-7 w-7" aria-hidden="true" />
      </div>
      <h1 className="mt-5 text-2xl font-semibold tracking-[-0.03em] text-ink">
        {t("notFound.title")}
      </h1>
      <p className="mt-2 max-w-md text-[13px] leading-6 text-secondary">
        {t("notFound.description")}
      </p>
      <Button
        className="mt-6"
        variant="primary"
        icon={<ArrowLeft className="h-4 w-4" aria-hidden="true" />}
        onClick={() => navigate("/")}
      >
        {t("notFound.back")}
      </Button>
    </Card>
  );
}

