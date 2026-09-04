#!/bin/bash

set -e

# ============================================================
# AWS EC2 Ubuntu - NVIDIA GPU + Docker + Ollama Setup
# ============================================================

# -----------------------------
# Configuration
# -----------------------------

OLLAMA_PORT="11434"

# Ollama parallel generations.
# Start with 1 or 2 and benchmark before increasing.
OLLAMA_NUM_PARALLEL="${OLLAMA_NUM_PARALLEL:-2}"

echo "=============================================="
echo " AWS EC2 GPU + Docker + Ollama Setup"
echo "=============================================="
echo ""
echo "Ollama parallel requests: ${OLLAMA_NUM_PARALLEL}"
echo ""

# ------------------------------------------------
# 0. Must be Ubuntu
# ------------------------------------------------

if [ ! -f /etc/os-release ]; then
    echo "ERROR: Cannot determine OS."
    exit 1
fi

source /etc/os-release

if [ "$ID" != "ubuntu" ]; then
    echo "ERROR: This script is intended for Ubuntu."
    exit 1
fi

echo "Detected OS: $PRETTY_NAME"
echo "Ubuntu codename: ${UBUNTU_CODENAME:-$VERSION_CODENAME}"
echo ""

# ------------------------------------------------
# 1. Update system
# ------------------------------------------------

echo "[1/10] Updating system packages..."

sudo apt update
sudo apt upgrade -y

# ------------------------------------------------
# 2. Install basic dependencies
# ------------------------------------------------

echo "[2/10] Installing basic dependencies..."

sudo apt install -y \
    ca-certificates \
    curl \
    gnupg \
    lsb-release \
    pciutils \
    ubuntu-drivers-common

echo ""
echo "Basic dependencies installed."

# ------------------------------------------------
# 3. Detect NVIDIA GPU
# ------------------------------------------------

echo "[3/10] Checking for NVIDIA GPU..."

if lspci | grep -qi nvidia; then

    echo ""
    echo "NVIDIA GPU detected:"
    lspci | grep -i nvidia

else

    echo ""
    echo "WARNING: NVIDIA GPU was not detected."
    echo "Continuing anyway..."

fi

echo ""

# ------------------------------------------------
# 4. Install NVIDIA driver
# ------------------------------------------------

echo "[4/10] Installing recommended NVIDIA GPU driver..."

sudo apt update

echo ""
echo "Available NVIDIA driver recommendation:"
echo ""

ubuntu-drivers devices || true

echo ""
echo "Installing Ubuntu's recommended driver..."
echo ""

sudo ubuntu-drivers install --gpgpu

echo ""
echo "NVIDIA driver installation completed."
echo ""

# ------------------------------------------------
# 5. Install Docker CE
# ------------------------------------------------

echo "[5/10] Installing Docker Engine..."

# Remove conflicting packages if present.
# Ignore errors if they aren't installed.

sudo apt remove -y \
    docker.io \
    docker-compose \
    docker-doc \
    podman-docker \
    containerd \
    runc \
    2>/dev/null || true

# Docker repository key

sudo install -m 0755 -d /etc/apt/keyrings

sudo curl -fsSL \
    https://download.docker.com/linux/ubuntu/gpg \
    -o /etc/apt/keyrings/docker.asc

sudo chmod a+r /etc/apt/keyrings/docker.asc

# Docker repository

sudo tee /etc/apt/sources.list.d/docker.sources > /dev/null <<EOF
Types: deb
URIs: https://download.docker.com/linux/ubuntu
Suites: ${UBUNTU_CODENAME:-$VERSION_CODENAME}
Components: stable
Architectures: $(dpkg --print-architecture)
Signed-By: /etc/apt/keyrings/docker.asc
EOF

sudo apt update

sudo apt install -y \
    docker-ce \
    docker-ce-cli \
    containerd.io \
    docker-buildx-plugin \
    docker-compose-plugin

sudo systemctl enable --now docker

echo ""
echo "Docker installed successfully."

# ------------------------------------------------
# 6. Configure Docker for current user
# ------------------------------------------------

echo "[6/10] Configuring Docker for non-root usage..."

sudo usermod -aG docker "$USER"

echo ""
echo "User '$USER' added to docker group."

# Detect whether current shell already has docker group

if groups "$USER" | grep -qw docker; then
    echo "Docker group is already active for this user."
else
    echo ""
    echo "NOTE:"
    echo "The docker group will become active after logging"
    echo "out and logging back in (or starting a new shell)."
fi

# ------------------------------------------------
# 7. Install NVIDIA Container Toolkit
# ------------------------------------------------

echo "[7/10] Installing NVIDIA Container Toolkit..."

# NVIDIA repository key

curl -fsSL \
    https://nvidia.github.io/libnvidia-container/gpgkey \
    | sudo gpg --dearmor \
    -o /usr/share/keyrings/nvidia-container-toolkit-keyring.gpg

# NVIDIA repository

curl -s -L \
    https://nvidia.github.io/libnvidia-container/stable/deb/nvidia-container-toolkit.list \
    | sed \
        's#deb https://#deb [signed-by=/usr/share/keyrings/nvidia-container-toolkit-keyring.gpg] https://#g' \
    | sudo tee /etc/apt/sources.list.d/nvidia-container-toolkit.list \
    > /dev/null

sudo apt update

sudo apt install -y nvidia-container-toolkit

# Configure Docker runtime

sudo nvidia-ctk runtime configure --runtime=docker

# Restart Docker

sudo systemctl restart docker

echo ""
echo "NVIDIA Container Toolkit installed."
echo "Docker NVIDIA runtime configured."

# ------------------------------------------------
# 8. Install / configure Ollama Snap
# ------------------------------------------------

echo "[8/10] Installing/configuring Ollama..."

# Install Snap if necessary

if ! command -v snap >/dev/null 2>&1; then

    echo "Snap is not installed."
    echo "Installing snapd..."

    sudo apt install -y snapd

    sudo systemctl enable --now snapd.socket

fi

# Install Ollama if not already installed

if snap list ollama >/dev/null 2>&1; then

    echo "Ollama Snap is already installed."

else

    echo "Installing Ollama Snap..."

    sudo snap install ollama

fi

echo ""

# ------------------------------------------------
# Configure Ollama listener
# ------------------------------------------------
#
# IMPORTANT:
#
# Ollama is managed by the Snap service.
# DO NOT run:
#
#     ollama serve
#
# manually.
#
# Docker containers need to reach Ollama through the
# EC2 host, so Ollama must listen on 0.0.0.0:11434.
#
# ------------------------------------------------

echo "Configuring Ollama listener..."

sudo snap set ollama host="0.0.0.0:${OLLAMA_PORT}"

# Restart Snap-managed Ollama service

sudo systemctl restart snap.ollama.listener.service

sleep 3

# ------------------------------------------------
# Configure OLLAMA_NUM_PARALLEL
# ------------------------------------------------
#
# The Ollama Snap service needs the environment variable
# in the service environment.
#
# Use a systemd drop-in so the setting survives service
# restarts.
#
# ------------------------------------------------

echo ""
echo "Configuring OLLAMA_NUM_PARALLEL=${OLLAMA_NUM_PARALLEL}..."

sudo mkdir -p \
    /etc/systemd/system/snap.ollama.listener.service.d

sudo tee \
    /etc/systemd/system/snap.ollama.listener.service.d/override.conf \
    > /dev/null <<EOF
[Service]
Environment="OLLAMA_NUM_PARALLEL=${OLLAMA_NUM_PARALLEL}"
EOF

sudo systemctl daemon-reload

sudo systemctl restart snap.ollama.listener.service

sleep 3

echo ""
echo "Ollama service restarted."

# ------------------------------------------------
# 9. Verify installation
# ------------------------------------------------

echo "[9/10] Verifying installation..."

echo ""
echo "=============================================="
echo " Docker"
echo "=============================================="

docker --version || true

echo ""
echo "Docker Compose:"
docker compose version || true

echo ""
echo "Docker Buildx:"
docker buildx version || true

echo ""
echo "=============================================="
echo " NVIDIA"
echo "=============================================="

if command -v nvidia-smi >/dev/null 2>&1; then
    nvidia-smi
else
    echo "nvidia-smi is unavailable."
    echo "A reboot may be required."
fi

echo ""
echo "=============================================="
echo " Ollama"
echo "=============================================="

echo ""
echo "Ollama version:"
ollama --version || true

echo ""
echo "Ollama service:"
sudo systemctl status \
    snap.ollama.listener.service \
    --no-pager \
    || true

echo ""
echo "Ollama listener:"
sudo ss -lntp | grep ":${OLLAMA_PORT}" || true

echo ""
echo "OLLAMA_NUM_PARALLEL:"
sudo systemctl show \
    snap.ollama.listener.service \
    --property=Environment \
    || true

echo ""
echo "Ollama models:"
ollama list || true

# ------------------------------------------------
# 10. Docker GPU test
# ------------------------------------------------

echo "[10/10] Testing NVIDIA GPU access from Docker..."

echo ""

if docker info >/dev/null 2>&1; then

    docker run --rm \
        --gpus all \
        nvidia/cuda:12.6.2-base-ubuntu24.04 \
        nvidia-smi

else

    echo "WARNING: Current shell cannot access Docker without sudo."
    echo ""
    echo "This usually means the docker group has not been"
    echo "activated yet."
    echo ""
    echo "Log out and log back in, then run:"
    echo ""
    echo "    docker run --rm --gpus all \\"
    echo "      nvidia/cuda:12.6.2-base-ubuntu24.04 nvidia-smi"

fi

# ============================================================
# COMPLETE
# ============================================================

echo ""
echo "=============================================="
echo " INSTALLATION COMPLETE"
echo "=============================================="

echo ""
echo "Configuration:"
echo ""
echo "  Ollama port:            ${OLLAMA_PORT}"
echo "  Ollama host:            0.0.0.0"
echo "  Ollama parallel:        ${OLLAMA_NUM_PARALLEL}"
echo ""

echo "IMPORTANT:"
echo ""
echo "1. If the NVIDIA driver was newly installed, reboot:"
echo ""
echo "       sudo reboot"
echo ""
echo "2. After reconnecting, verify:"
echo ""
echo "       nvidia-smi"
echo "       docker ps"
echo "       docker compose version"
echo ""
echo "3. Verify Ollama:"
echo ""
echo "       ollama list"
echo "       ollama ps"
echo ""
echo "4. Verify Ollama parallel setting:"
echo ""
echo "       sudo systemctl show \\"
echo "         snap.ollama.listener.service \\"
echo "         --property=Environment"
echo ""
echo "5. Verify Ollama listener:"
echo ""
echo "       sudo ss -lntp | grep :11434"
echo ""
echo "6. Test Docker GPU:"
echo ""
echo "       docker run --rm --gpus all \\"
echo "         nvidia/cuda:12.6.2-base-ubuntu24.04 nvidia-smi"
echo ""
echo "7. DO NOT start a second Ollama server manually."
echo "   Ollama is managed by Snap/systemd."
echo ""
echo "=============================================="