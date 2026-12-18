# Bar Cart

A phone web app (PWA) that shows which cocktails you can make from what's in your bar, which ones you're one swap or one bottle away from, and how to make each one. Everything stays on the phone, it works offline, and there's no AI or server at runtime.

Live at **https://benstev1.github.io/jonas-bday/**. On an iPhone, open it in Safari, tap Share, then **Add to Home Screen**.

See [DESIGN.md](DESIGN.md) for the design and §15 for what was built.

## Develop

Requires Node 20.

```bash
npm install
npm run dev        # http://localhost:5173/jonas-bday/
npm test           # matcher tests on the real data
npm run build      # typecheck + production build into app/dist
```

## Rebuild the drink data

The generated files (`app/public/data/drinks.json`, `app/src/data/*.json`) are committed, so building and deploying don't need this. To change the taxonomy (`data/taxonomy/*.txt`) or refresh the recipes:

```bash
mkdir -p data/raw
curl -L -o data/raw/diffords.csv https://huggingface.co/datasets/erwanlc/cocktails_recipe/resolve/main/train.csv
npm run data       # writes the JSON plus data/reports/*.txt (mapping audit, auto ingredients)
```

## Deploy

Every push to `main` runs `.github/workflows/pages.yml`, which tests, builds and publishes to GitHub Pages. One-time setup: in the repo's **Settings → Pages**, set **Source** to **GitHub Actions**.

Recipe data comes from Difford's Guide, via a public dataset, for personal use.
