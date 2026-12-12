# ToiletCheck static project archive

This repository is the read-only, zero-server-cost project archive for ToiletCheck.

- Hosting: GitHub Pages
- Runtime: static HTML, CSS, JavaScript and JSON only
- Map: Leaflet with OpenStreetMap tiles
- Dataset: reviewed public records originating from MOENV `FAC_P_07`
- License: Government Open Data License, version 1
- Privacy boundary: no account, email, review, submission, safety report, private image or production secret

The original application used Next.js, FastAPI and PostgreSQL. Those dynamic services are intentionally
not part of this archive.

## Publish

1. Create a public GitHub repository using the Free plan.
2. Copy the complete contents of `archive-site/` to the repository root.
3. In **Settings → Pages**, select **GitHub Actions** as the source.
4. Push to `main`, then wait for the `Deploy static archive to GitHub Pages` workflow.

Do not add production environment files, backups, credentials or user-generated data to the public
repository.

Data attribution: 環境部環境管理署「全國公廁建檔資料」（FAC_P_07），依政府資料開放授權條款第 1 版使用。

- Dataset: <https://data.moenv.gov.tw/dataset/detail/FAC_P_07>
- License: <https://data.gov.tw/license>
