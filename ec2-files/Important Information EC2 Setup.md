# Important Information for EC2 Setup

## Docker Volume Permissions

Certain Docker containers run as specific non-root users. If their mapped host volumes (e.g., in `.data/`) don't have the matching ownership, they will fail to start (permission denied).

If this happens, fix the permissions using `chown`:

- **Grafana**: Runs as user `472`
  ```bash
  sudo chown -R 472:472 .data/grafana-storage
  ```
- **Prometheus**: Runs as user `65534` (nobody)
  ```bash
  sudo chown -R 65534:65534 .data/prometheus
  ```
- **Loki**: Runs as user `10001`
  ```bash
  sudo chown -R 10001:10001 .data/loki
  ```

# Running setup-docker-gpu.sh

```bash
sudo OLLAMA_NUM_PARALLEL=2 ./setup.sh
```

# System Specifications:

cat /etc/os-release
uname -r
lspci | grep -i nvidia
ubuntu-drivers devices
apt-cache policy nvidia-driver-580-server nvidia-driver-580 nvidia-open