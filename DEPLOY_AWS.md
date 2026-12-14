# AWS EC2 Deployment Guide (All-in-One)

This project runs its full production stack (`postgres` + `pgvector`, `redis`, `backend`, `celery_worker`, `celery_beat`, `frontend`, and `caddy` with automatic HTTPS) via [`docker-compose.prod.yml`](./docker-compose.prod.yml).

## 1. Launch an EC2 Instance
1. Open **AWS Console → EC2 → Launch instance**.
2. **AMI:** Ubuntu Server 24.04 LTS (64-bit x86).
3. **Instance type:** `t3.large` (2 vCPU, 8 GB RAM) minimum, or **`t3.xlarge` (4 vCPU, 16 GB RAM)** recommended for InsightFace + OpenCLIP AI workloads.
4. **Storage:** **30 GB** (or 50 GB) `gp3` root volume (Docker images + AI model weights + thumbnails need space).
5. **Key pair:** Create or select an `.pem` key pair so you can SSH in.
6. **Security Group (Inbound rules):**
   - **SSH (22):** Your IP
   - **HTTP (80):** `0.0.0.0/0` (needed for Caddy Let's Encrypt certificate verification)
   - **HTTPS (443):** `0.0.0.0/0` (team access)

## 2. Connect and Deploy
SSH into your EC2 instance:
```bash
ssh -i your-key.pem ubuntu@<EC2-PUBLIC-IP>
```

Clone the repository and run the bootstrap script:
```bash
git clone https://github.com/ARADHY1234-STAR/ai-photo-finder.git
cd ai-photo-finder
chmod +x deploy/ec2-bootstrap.sh
./deploy/ec2-bootstrap.sh
```

The script automatically:
- Installs Docker and Docker Compose
- Detects the EC2 public IP and configures `<EC2-PUBLIC-IP>.sslip.io` with automatic HTTPS via Caddy (required for browser webcam selfie capture)
- Generates secure `SECRET_KEY`, `TOKEN_ENCRYPTION_KEY`, and `POSTGRES_PASSWORD` in `.env`
- Builds and starts all 7 containers

## 3. Verify
Open `https://<EC2-PUBLIC-IP>.sslip.io` in your browser, or check:
```bash
sudo docker compose -f docker-compose.prod.yml ps
sudo docker compose -f docker-compose.prod.yml logs -f caddy backend
```

## 4. Optional: Enable Google Drive / OneDrive OAuth
Edit `.env` on the EC2 instance to add `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_API_KEY`, or Microsoft credentials, then restart the backend and worker:
```bash
sudo docker compose -f docker-compose.prod.yml up -d backend celery_worker
```
Make sure `https://<EC2-PUBLIC-IP>.sslip.io/api/v1/auth/google/callback` (or `/microsoft/callback`) is added as an authorized redirect URI in your Google/Azure OAuth app.

## 5. Updating Later
After pushing changes to GitHub:
```bash
cd ai-photo-finder
git pull origin main
sudo docker compose -f docker-compose.prod.yml up -d --build
```
