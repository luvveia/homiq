# HomiQ

Estimate your electric bill before it arrives.

HomiQ is a Progressive Web App (PWA) for households. You list your appliances, and it estimates the current billing period in pesos and kWh. Meter readings and past bills correct the estimate.

## Features
- **Appliances:** 41 presets plus your own, with separate weekday and weekend hours.
- **Days:** mark days you were away, had guests, had a brownout, or used something more or less.
- **Meter:** compare real readings with the app's estimate.
- **Bills:** keep past bills, see your price per kWh and a monthly chart.
- **Spending limit, savings tip and accuracy rating.**
- **Guided tour, light/dark mode and color themes.**
- **Backup and restore** as a JSON file.
- **Works offline** and can be installed on a phone.
- **Optional cloud sync** with a Firebase email account.

## How the estimate works
For each appliance and day:

    kWh = watts × quantity × (percent drawing power ÷ 100) × hours × share of days used ÷ 1000

The day's marks (away, guests, brownout, more or less) adjust the hours. The daily totals for the billing period are added, multiplied by a correction factor from your meter and bills, then by your price per kWh.

**Example:** one 60 W fan, 8 hours a day, at ₱15.5903 per kWh, uses 0.48 kWh a day. Over 30 days that is 14.4 kWh, about ₱225.

## Accuracy and limits
This is an estimate, not a bill. It uses one flat price and typical wattages. Check your appliance labels, add bills, and read your meter regularly.

## Built with
HTML, CSS and JavaScript (no build step), a service worker, localStorage, and optionally Firebase Authentication and Cloud Firestore.

## Files
| File | Purpose |
|---|---|
| `index.html` | Screens, styles and calculations |
| `cloud.js` | Sign-in and cloud sync |
| `firebase-config.js` | Your Firebase settings |
| `firestore.rules` | Database security rules |
| `sw.js` | Offline support |
| `manifest.webmanifest`, `icon*.png` | Installable app details |

## Run on your computer
Opening the file directly will not load sync or offline support. In the project folder, run:

    python -m http.server 8000

Then open http://localhost:8000.

## Setup
- [GitHub and GitHub Pages](GITHUB_SETUP.md)
- [Firebase](FIREBASE_SETUP.md)

## Data and privacy
Data is saved in the browser. If you sign in, a copy is stored in your Firestore under your account. Signing out does not erase the phone's data, so on a shared phone use **Erase everything** after signing out. Erasing while signed in also erases the cloud copy.

## Author
Venice B. Pentiño, BS Computer Engineering, STI College Lucena
