# Hotel Operations, P&L Calendar & Daily Updates Dashboard

A mobile-first, responsive, real-time Hotel Operations & Financial Dashboard built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **Shadcn UI**, and **Firebase (Cloud Firestore + Firebase Auth)**.

## Key Features

- **4-Level Role-Based Access Control** (`front_office`, `hotel_manager`, `head_office`, `system_admin`) enforced in both UI and `firestore.rules`.
- **Interactive Monthly P&L Calendar** with Sri Lankan Rupee (`Rs.`) formatting, color-coded Profit/Loss/Break-even states, Approval lock badges, and confirmed function star highlights.
- **5-Slide Day Drawer** (`Summary → Finance → Rooms → Functions → Updates`) with left/right buttons, keyboard arrow navigation, and clickable slide pills.
- **Atomic Financial Ledger (`src/lib/firebase/operations.ts`)**: All transactions run in Firestore `runTransaction` to update `daily_summaries/{YYYY-MM-DD}` and automatically revert `approved` days to `reapproval_needed` if modified post-approval.
- **Double-Booking Prevention (`src/lib/booking-validation.ts`)**: Blocks conflicting `Morning`, `Day`, `Night`, and `Full Day` venue bookings.
- **Dynamic System Admin Settings Panel**: Add and manage Venues, Rooms, Petty Cash Expense Categories, Event Types, Booking Sources, and User Roles directly in Cloud Firestore with zero hardcoded data.

## Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env.local` and configure your Firebase project credentials.
3. Deploy Firestore Security Rules:
   ```bash
   firebase deploy --only firestore:rules
   ```
4. Create your first `system_admin` user in Firebase Authentication and add their `users/{uid}` document in Firestore with `role: "system_admin"`.
5. Run the development server:
   ```bash
   npm run dev
   ```
6. Sign in as `system_admin` and open **System Settings** to add your Venues, Rooms, Expense Categories, Event Types, Booking Sources, and Staff Roles.
