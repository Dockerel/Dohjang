# 도장 (Dohjang)

**도착한 장소마다** — 여행 전 그룹을 만들어 동행자를 초대하고, 멤버별 사진·영상 디렉터리로 원본을 공유하며, EXIF 위치 정보 기반으로 세계지도 위에 핀(설명 + 사진 최대 5장)을 찍어 기록·공유하는 서비스입니다.

## Repository Structure

```text
dohjang/
├── backend/              # NestJS + Prisma + PostgreSQL(PostGIS) + S3/MinIO/R2
├── frontend/             # Flutter (iOS / Android)
├── infra/                # Local Docker Compose (PostgreSQL + MinIO)
├── k8s/                  # Kubernetes Kustomize (base + dev/prod overlays)
└── .github/workflows/    # GitHub Actions CI/CD (backend + frontend)
```

## Local Development

### 1. Start PostgreSQL + MinIO
```bash
cd infra
docker compose up -d
```

### 2. Backend (NestJS)
```bash
cd backend
cp ../.env.example .env
npm ci
npx prisma migrate dev
npm run start:dev
```
Swagger API Docs: `http://localhost:3000/api/docs`

### 3. Frontend (Flutter)
```bash
cd frontend
flutter pub get
flutter run --dart-define=API_BASE_URL=http://localhost:3000
```

## Kubernetes Deployment
```bash
kubectl kustomize k8s/overlays/dev | kubectl apply -f -
```
