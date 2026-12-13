# Domain Template Extension Contract

## Status

The domain template contract is reserved for a future release. Research Atelier does not install, display, or apply any discipline template in the current version.

No ocean, DAS, machine-learning, remote-sensing, biomedical, materials, or other discipline template is enabled by default.

## Boundary

The core workspace remains domain-agnostic:

- Dashboard
- Projects
- Tasks
- Calendar
- Literature
- Data Library
- Analysis Lab
- Python Lab
- AI Lab
- Notes
- Knowledge Base
- Writing
- AI Assistant
- Research Analytics
- Settings

A template may add optional project defaults, task suggestions, module presets, terminology, and analysis adapters. It must not silently replace a core module, mutate existing research records, install Python packages, download data, or change cloud-upload consent.

## Template Shape

The TypeScript contract is defined in `src/domain/domain-template.ts`.

Required identity fields:

- `id`: stable lowercase identifier.
- `version`: semantic version string.
- `name` and `description`: localization keys rather than hardcoded runtime copy.
- `source`: built-in, local, or community.
- `disciplines`: informational labels only.

Optional contribution fields:

- `projectDefaults`: category, suggested title, and generic status.
- `taskTemplates`: suggested titles, priorities, and relative due offsets.
- `modulePresets`: optional settings for implemented modules only.
- `analysisPresets`: identifiers that must be resolved by installed backend adapters.

## Installation Rules for a Future Release

1. Validate the manifest against a versioned schema before enabling it.
2. Display the exact project defaults and module changes to the user.
3. Require explicit user confirmation before creating records or changing settings.
4. Never overwrite existing projects, tasks, notes, files, Python environments, or settings.
5. Never install packages or execute code as part of template installation.
6. Keep template provenance and version in the local operation log.
7. Allow users to disable a template without deleting their research records.

## Persistence Proposal

A future implementation should store template manifests separately from user content, for example:

```text
domain_templates
  id
  version
  name_key
  description_key
  source
  manifest_json
  installed_at
  disabled_at
```

Applying a template should create normal user-owned project and task records plus optional settings. It should not introduce a second data model for projects or tasks.
