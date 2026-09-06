# Gemini Journal & Reflection

A production-grade, user-authenticated journaling web application powered by **Gemini 3.6 Flash** and **Cloud Firestore**, with strict user data isolation and Secret Manager integration.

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
