# AquaPulse — Ocean Hazard Intelligence & Early Warning Platform

**A Full-Stack Coastal Hazard Monitoring, Geospatial Intelligence & Early Warning System**

AquaPulse is an intelligent coastal hazard monitoring platform designed to collect, analyze, and visualize coastal threat reports. By integrating Natural Language Processing (NLP), geospatial analytics, and interactive GIS visualization, the platform transforms unstructured citizen observations into structured incident intelligence.

The system helps identify potential coastal threats, detect spatial patterns, consolidate related reports, and provide a centralized view of coastal hazard activity.

---

## Key Features

### 1. Intelligent Hazard Classification
- Automatically classifies incoming reports into five coastal hazard categories:
  - Coastal Flooding
  - Abnormal Waves
  - Storm Surge
  - Coastal Erosion
  - Marine Incidents
- Uses NLP techniques for text classification and information extraction.
- Generates confidence and severity assessments.

### 2. Geospatial Clustering & Incident Detection
- Groups geographically related reports into unified incidents.
- Uses MongoDB geospatial indexing for proximity-based analysis.
- Calculates incident centroids and identifies coastal hotspots.
- Supports incident merging, splitting, and verification.

### 3. Location Intelligence
- Extracts coastal locations using gazetteer-based location recognition.
- Supports browser GPS coordinates and interactive map-based location selection.
- Integrates OpenStreetMap reverse geocoding.
- Converts geographic coordinates into human-readable locality information.

### 4. Interactive GIS Dashboard
- Interactive coastal hazard visualization using Leaflet.
- Severity-coded report and incident markers.
- Spatial clustering and hotspot radius overlays.
- Heatmap visualization for hazard density.
- Coastal location search and map-based exploration.

### 5. Analytics & Reporting
- Hazard category distribution.
- Temporal hazard trends.
- Regional incident distribution.
- Severity-based analysis.
- Identification of major coastal hotspots.
- CSV export for analytical reporting.

### 6. Incident Management & Security
- Centralized incident and report management.
- Single-administrator authentication.
- Secure session management and access protection.
- Administrative audit logging.
- Report moderation and incident verification.

---

## Technology Stack

| Category | Technologies |
|---|---|
| Frontend | React, Vite, Tailwind CSS |
| Mapping | Leaflet, OpenStreetMap |
| Data Visualization | Recharts |
| Backend | Node.js, Express.js |
| Database | MongoDB, GeoJSON, 2dsphere Indexing |
| NLP & AI | Python, FastAPI, spaCy, TF-IDF |
| Geospatial Processing | Gazetteer Extraction, Reverse Geocoding |
| Authentication | bcrypt, Secure Sessions, JWT-based Recovery |

---

## System Architecture

AquaPulse follows a modular full-stack architecture consisting of a React frontend, Node.js backend, MongoDB database, and an independent Python NLP microservice.

```text
          ┌─────────────────────────┐
          │     React Frontend      │
          │                         │
          │ Dashboard | GIS Map     │
          │ Reports   | Analytics   │
          └────────────┬────────────┘
                       │
                  REST APIs
                       │
          ┌────────────▼────────────┐
          │    Node.js Backend      │
          │                         │
          │ Report Processing       │
          │ Incident Management     │
          │ Geospatial Clustering   │
          │ Authentication          │
          └───────┬─────────┬───────┘
                  │         │
          ┌───────▼────┐  ┌─▼────────────────┐
          │  MongoDB   │  │ Python FastAPI   │
          │            │  │ NLP Microservice │
          │ Reports    │  │                  │
          │ Incidents  │  │ Classification   │
          │ Sessions   │  │ Location Extract │
          │ Audit Logs │  │ Severity Analysis│
          └────────────┘  └──────────────────┘
```

---

## Project Structure

```text
ocean-hazard-platform/
│
├── src/                  # React frontend
│   ├── api/
│   ├── components/
│   ├── context/
│   ├── pages/
│   └── utils/
│
├── backend/              # Node.js and Express API
│   ├── scripts/
│   └── src/
│       ├── config/
│       ├── controllers/
│       ├── middleware/
│       ├── models/
│       ├── routes/
│       ├── services/
│       └── utils/
│
├── nlp-service/          # Python NLP microservice
│   ├── app/
│   ├── Dockerfile
│   └── requirements.txt
│
├── public/
├── vercel.json
└── package.json
```

---

## Team & Contributions

| Team Member | Responsibility |
|---|---|
| Kartik Gupta | Backend Development |
| Kesar Agrawal | NLP / AI Development |
| Tanya Agrawal | Frontend Development & UI |
| Toshi Singh | Geospatial Analytics & Database |

**Project Supervisor:** Mr. Ankit Gaur, Assistant Professor, CEA Department.

---

## Project Objective

AquaPulse aims to improve coastal situational awareness by combining citizen-generated observations, automated hazard classification, geospatial intelligence, and centralized incident monitoring into a unified platform.

The project demonstrates the practical application of full-stack development, NLP, database management, and geospatial technologies in addressing real-world coastal monitoring challenges.

---

*Developed as a collaborative academic project focused on intelligent coastal hazard monitoring and geospatial early warning systems.*