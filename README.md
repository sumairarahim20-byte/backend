# Sahulat Backend (Express + MongoDB + JWT)

Standalone REST API backend for **Sahulat – One App for Everyday Services**.

## Environment Variables (Vercel / Render / Local `.env`)

- `MONGODB_URI`: Your MongoDB Atlas connection string (ensure Network Access allows `0.0.0.0/0` for Vercel).
- `JWT_SECRET`: Strong secret string for signing JWT Bearer tokens.
- `ADMIN_INVITE_CODE`: Secret invite code required for registering admin accounts.
- `FRONTEND_URL`: Exact origin of your deployed frontend (e.g., `https://sahulat-frontend.vercel.app`).

## Run Locally

```bash
npm install
npm run dev    # Runs on http://localhost:5000
```

## Deploy on Vercel

1. Push the contents of this `backend/` folder to your backend GitHub repository.
2. Import that repository as a separate project in Vercel.
3. Add `MONGODB_URI`, `JWT_SECRET`, `ADMIN_INVITE_CODE`, and `FRONTEND_URL` in **Project Settings → Environment Variables**.
4. Deploy — your API will be available at `https://<your-backend>.vercel.app/api`.
5. Set `VITE_API_URL=https://<your-backend>.vercel.app/api` in your **Frontend** Vercel project and redeploy the frontend.
