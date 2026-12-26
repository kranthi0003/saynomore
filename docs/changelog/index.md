# Changelog

The website follows `main`. Downloadable packages follow [GitHub Releases](https://github.com/kranthi0003/saynomore/releases). Compare the version in the footer or `/health` before reporting an issue.

## Website

- [saynomore.app](https://saynomore.app/) is the primary address for the site, sample demo and documentation. GitHub Pages remains a fallback.
- Added searchable guides, API and CLI references, and links from the landing page and demo.
- Try the [sample savings calculator](https://saynomore.app/#examples) and [AI examples](https://saynomore.app/#ai) without uploading a statement or contacting a model.

## 0.2.0

- Added Apple Silicon and Intel Mac downloads, a CLI tarball and installer, and a multi-architecture Docker image.
- Compose uses a published release instead of reusing the local development image. Source builds use an explicit override.
- Added version information to the footer and health endpoints.
- Includes the redesigned subscriptions report with a monthly estimate, actual payment history and a review queue.

See [release assets](https://github.com/kranthi0003/saynomore/releases/tag/v0.2.0) and [upgrading](../upgrading/).

## Initial implementation

Self-hosted statement import, recurring-charge detection, plan tracking, cancellation tools, optional AI and a sample-data demo. See the [original source](https://github.com/kranthi0003/saynomore/commit/1473ba7b5ba02844791e9cc9dde8ec2d284b1e72).
