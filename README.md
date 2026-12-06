# Sahulat Backend API (Node.js + Express + Mongoose)

Independent REST API server for **Sahulat – One App for Everyday Services**.

## Environment Variables

Copy `.env.example` to `.env` and fill in your secrets:
```env
PORT=5000
NODE_ENV=development
MONGODB_URI=mongodb+srv://<user>:<password>@cluster.mongodb.net/sahulat
JWT_SECRET=your_random_32_plus_char_secret
ADMIN_INVITE_CODE=your_admin_invite_code
FRONTEND_URL=http://localhost:5173
```

Optional Cloudinary configuration (if omitted, verification uploads use protected local disk storage in `uploads/verification/`):
```env
CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=
```

## Commands

```bash
npm install
npm run seed    # Seeds categories, services, demo users, bookings, and wallets
npm run dev     # Starts server with file watch
npm start       # Production server start (node server.js)
npm test        # Runs automated security & E2E integration tests
```

## Health Check

`GET /api/health` returns JSON service health status.
# backend
