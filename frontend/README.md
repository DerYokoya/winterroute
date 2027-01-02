# Winter Route frontend

React + TypeScript + Vite + MapLibre frontend for the Winter Route walking router.

## Run locally

From the repository root, start the backend:

```bash
pip install -r requirements.txt
python -m zipfile -e data/montreal_walk.graphml.zip data/
uvicorn backend.main:app --reload
```

Then start the frontend:

```bash
cd frontend
npm install
npm run dev
```

Open the Vite URL, usually `http://localhost:5173`. The frontend calls the backend on the same host at port `8000`; set `VITE_API_BASE` only if the API is hosted elsewhere.

## Checks

```bash
npm run lint
npm run build
npm test
```
