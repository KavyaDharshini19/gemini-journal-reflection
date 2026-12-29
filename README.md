# Gemini Journal & Reflection

A user-authenticated journaling web application powered by **Gemini** and **Cloud Firestore**, built with security-first practices: Google sign-in, server-side token verification, owner-only Firestore rules and Secret Manager for the API key.

> **Demo project only.** This is a portfolio and learning project, not a production service. Please use test content only and do not store sensitive or confidential information in it. It runs on a small personal budget and may be rate-limited or taken offline at any time.

## Known Limits

- **Not end-to-end encrypted.** Data is encrypted at rest by Google's infrastructure and each user can only read their own entries, but the project owner could view stored data in the Firebase console.
- **The hidden vault is a screen lock, not encryption.** The PIN is checked on the device and hides entries from view; it does not encrypt them.
- **Entries are sent to Google's Gemini API** to generate replies, summaries and mood labels.
- **Usage limits.** Each user can send 50 Gemini messages per day (8 per minute). Counters are kept in server memory, so with several Cloud Run instances the real ceiling can be higher. Change the daily number with the `DAILY_MESSAGE_LIMIT` environment variable.
- **Exports.** PDF export cannot render emoji or non-Latin scripts (for example Tamil); the Word export (`.doc`) can.
- **No formal security audit or penetration test** has been done.
- **Not medical or mental-health advice.**

---

## 1. Environment & Prerequisites

Ensure the Google Cloud SDK (`gcloud`) and Firebase CLI are installed:

```bash
# Verify Google Cloud CLI installation
gcloud --version

# Authenticate with Google Cloud
gcloud auth login
gcloud config set project YOUR_PROJECT_ID

# Enable required Google Cloud APIs
gcloud services enable \
  run.googleapis.com \
  secretmanager.googleapis.com \
  firestore.googleapis.com \
  cloudbuild.googleapis.com
```

---

## 2. Cloud Firestore Security Configuration

Provision Cloud Firestore in Native mode:

```bash
gcloud firestore databases create --location=asia-east1
```

Deploy the strict, owner-bound Firestore security rules:

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{userId}/interactions/{interactionId} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
    }
  }
}
```

Deploy via Firebase CLI:
```bash
firebase deploy --only firestore:rules
```

---

## 3. Secret Management Setup (Gemini API Key)

Create and populate the `GEMINI_API_KEY` in Google Cloud Secret Manager:

```bash
# Create and populate the secret
gcloud secrets create GEMINI_API_KEY --replication-policy="automatic"
echo -n "YOUR_API_KEY" | gcloud secrets versions add GEMINI_API_KEY --data-file=-

# Grant the default Cloud Run service account access to read the secret
gcloud secrets add-iam-policy-binding GEMINI_API_KEY \
  --member="serviceAccount:YOUR_PROJECT_NUMBER-compute@developer.gserviceaccount.com" \
  --role="roles/secretmanager.secretAccessor"
```

---

## 4. Cloud Run Deployment Flow

Build and deploy the application container to Google Cloud Run:

```bash
# Deploy to Google Cloud Run binding the secret to GEMINI_API_KEY
gcloud run deploy gemini-journal \
  --source . \
  --platform managed \
  --region asia-east1 \
  --allow-unauthenticated \
  --set-secrets="GEMINI_API_KEY=GEMINI_API_KEY:latest" \
  --port 3000
```

---

## 5. Required Campaign Labeling

Apply the mandatory challenge verification label to your deployed Cloud Run service:

```bash
gcloud run services update <SERVICE_NAME> \
  --update-labels=dev-tutorial=cloud-run-ai-challenge \
  --region=<REGION>
```

---

## 6. Architecture & Security Compliance

- **User Authentication**: Firebase Authentication via Google Sign-In with passwordless federated credentials.
- **Strict Data Isolation**: Every journal entry and AI reflection is saved under `/users/{userId}/interactions/{interactionId}`. Users cannot read, write, or delete another user's records.
- **Resilient AI Fallback**: Multi-tier model fallback ladder (`gemini-3.6-flash` &rarr; `gemini-3.1-flash-lite` &rarr; `gemini-flash-latest` &rarr; `gemini-3.7-flash`) with error handling.
- **Zero-Crash Payload Hygiene**: Recursive `undefined`-stripping guarantees error-free Firestore document persistence.
Known Issues / Troubleshooting

A few gotchas encountered while building and deploying this project — documented here so others following a similar path don't have to rediscover them.

Cloud Run: "container failed to start and listen on the port" This generic message can hide several different root causes. Check Cloud Logging for the actual stderr output first, rather than assuming it's a timeout issue.

If you see TypeError [ERR_INVALID_ARG_TYPE] referencing fileURLToPath: your server code uses an ESM-only pattern (fileURLToPath(import.meta.url)) inside a CommonJS (.cjs) bundle, where import.meta.url is undefined. Fix: use CommonJS's native __dirname/__filename instead, or build to ESM (.mjs) output.
If there's no crash but the port still times out: check for a hardcoded port number (e.g. const PORT = 3000). Cloud Run's buildpacks default to port 8080 via the PORT env var. Always read process.env.PORT with a local fallback: const PORT = process.env.PORT || 3000;

gcloud run deploy --source . fails with an Artifact Registry / source annotation conflict If a service was previously published through Google AI Studio's own pipeline and you try to redeploy it directly via gcloud, you may hit: Source annotation has sources that are not referenced by a container. The simplest fix is to delete the service (gcloud run services delete SERVICE_NAME --region=REGION) and redeploy fresh — this does not affect Firestore, Firebase Auth, or Secret Manager data, only the Cloud Run compute service itself.

IAM permission errors when deploying manually via gcloud AI Studio's own Publish button handles some IAM plumbing invisibly. Deploying manually may surface these one at a time:

roles/logging.logWriter — needed for the build to write its own logs
roles/artifactregistry.writer — needed to push the built container image

Grant both to your Cloud Run service account (typically PROJECT_NUMBER-compute@developer.gserviceaccount.com) if you hit permission errors during a manual deploy.

GEMINI_API_KEY is not defined / API key not valid at runtime Confirm the secret actually exists (gcloud secrets list), that the service account has roles/secretmanager.secretAccessor on it, and that the Cloud Run service is bound to it via --update-secrets=GEMINI_API_KEY=gemini-api-key:latest — not a plain environment variable. A plain-text env var defeats the entire point of using Secret Manager.

Pushing to GitHub from Cloud Shell: "push declined due to repository rule violations" GitHub's secret-scanning push protection will block a push if it detects anything resembling a credential in your commit — including inside .bash_history, if you initialized your git repository in your Cloud Shell home directory rather than a dedicated project subfolder. Cloud Shell's home directory contains your full command history (which may include real secrets typed into printf/gcloud commands), plus unrelated tool configs (.gemini, .npm, .cache, etc.) that should never be part of your app's repository.

Fix: create a dedicated project folder, move only your actual app files into it, add a .gitignore covering .bash_history, .env, and any real config files (e.g. firebase-applet-config.json), then run git init inside that clean folder — not your home directory.

Artifacts
Console walkthrough
Document·MD 
Readme
Document·MD 
Ai studio constitution
Document·MD 
Firestore
RULES 
Production directives
Document·MD 
Ai studio copy paste blocks
Document·MD 
Index
JS 
Package
Code·JSON 
Index
Code·HTML 
Content

Implementation Overview 1. Firebase Provisioning & Project Binding: o Successfully provisioned Cloud Firestore and Firebase Authentication on Firebase project project-3411f6cd-5bd5-4def-95d. o Connected src/firebase.ts to firebase-applet-config.json, including the dedicated database identifier:

PASTED

{ "protoPayload": { "@type": "type.googleapis.com/google.cloud.audit.AuditLog", "status": { "code": 9, "message": "Ready condition status changed to False for Revision gemini-journal-reflection-00002-scc with message: The user-provided container failed to start and listen

PASTED






















