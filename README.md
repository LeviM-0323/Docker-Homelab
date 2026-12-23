# Docker Homelab

A self-hosted collection of services managed with Docker Compose: media tools, personal websites, infrastructure, monitoring, bots, and Minecraft hosting. The repository contains the deployment definitions and selected application source; service state and media live in host directories and are not automatically included in a clone.

This is a working homelab, not a one-command appliance. Paths, credentials, permissions, network access, and domain settings are specific to the host and must be reviewed before starting it.

## Contents

- [At a glance](#at-a-glance)
- [Services](#services)
- [Repository layout](#repository-layout)
- [Requirements](#requirements)
- [First-time setup](#first-time-setup)
- [Operating the stack](#operating-the-stack)
- [Networking and access](#networking-and-access)
- [Data and backups](#data-and-backups)
- [Security notes](#security-notes)
- [Troubleshooting](#troubleshooting)
- [Building and publishing images](#building-and-publishing-images)

## At a glance

| Area | What it does |
| --- | --- |
| Media | Streams and organizes the media library, with download and request automation |
| Web apps | Hosts personal sites, Adventure Book, Git, file sharing, and password management |
| Edge and networking | Routes web traffic, manages certificates, provides a Cloudflare tunnel and WireGuard |
| Operations | Provides a service dashboard, container logs, uptime checks, metrics, and image updates |
| Other | Runs Discord bots, a container registry, and Minecraft server management |

The main deployment is [docker-compose.yml](./docker-compose.yml). A separate [docker-compose-wsl.yml](./docker-compose-wsl.yml) exists for a different, reduced WSL-oriented setup; it is not an automatic override for the main file.

## Services

The table summarizes the services declared in the main Compose file. Some are reachable directly on the Docker host; others are routed by the reverse proxy or are only available to other containers.

| Group | Services | Purpose |
| --- | --- | --- |
| Media library | Plex, Sonarr, Radarr, Prowlarr, SABnzbd, Tautulli, Doplarr | Streaming, library organization, download management, monitoring, and Discord requests |
| Websites and apps | Portfolio, Adventure Book, Gitea, Vaultwarden, Pairdrop | Personal sites, photo/adventure collection, Git hosting, password management, and local file sharing |
| Web edge | Nginx, nginx-proxy, acme-companion | Web serving, Docker-aware reverse proxying, and TLS certificate automation |
| Databases and admin | MySQL, MariaDB, Adminer | Database services and a browser-based database interface |
| Bots and utilities | Levibot, Muse, diskwake | Discord bots and external-disk wake support |
| Infrastructure | Homepage, Cloudflare Tunnel, Cloudflare DDNS, WireGuard, Registry, Watchtower | Service dashboard, remote access, DNS updates, VPN, private image storage, and scheduled image updates |
| Monitoring | Dozzle, Uptime Kuma, Glances | Container logs, uptime checks, and host/container metrics |
| Game hosting | Crafty | Minecraft server management |
| Optional tests | portfolio-e2e, portfolio-test-db, portfolio-mailpit | Isolated portfolio end-to-end test environment, enabled by the `portfolio-test` profile |

Ports and hostnames are defined in Compose and can change. Common host-published web interfaces include Sonarr (`8989`), Radarr (`7878`), Prowlarr (`9696`), SABnzbd (`8081`), Tautulli (`8181`), Homepage (`3000`), Pairdrop (`6969`), Dozzle (`9999`), Uptime Kuma (`3001`), and Adminer (`8889`). The reverse proxy binds ports `80` and `443`; WireGuard uses UDP `51820`.

## Repository layout

```text
.
├── config/                    Per-service configuration and selected app source
│   ├── adventurebook-config/   Adventure Book site and API
│   ├── discord-bot/            Levibot source
│   ├── diskwake-config/        Disk-wake utility source
│   └── portfolio-config/       Portfolio application and tests
├── docs/                      Architecture and contributor documentation
├── docker-compose.yml         Main homelab deployment
├── docker-compose-wsl.yml     Separate WSL-oriented deployment
├── build-and-push-images.sh   Build/tag/push helper for custom images
└── .env_example               Environment-variable template
```

Most service configuration and runtime data are intentionally excluded from Git. A clone therefore will not contain the live database files, all application settings, media library, or credentials. Directories under `config/` may be host-specific and are not guaranteed to be fully represented in this repository.

## Requirements

- Docker Engine with the Docker Compose v2 plugin (`docker compose`, not the legacy `docker-compose` command).
- A Linux Docker host is the expected environment. The stack uses Linux paths, host networking for Plex and Watchtower, the Docker socket, and—in some services—Linux kernel modules and host process information.
- Storage for service configuration, databases, and media. Use paths on storage that is mounted and available before Docker starts.
- DNS, firewall/router rules, and any external tunnel configuration required for the hostnames or remote access you intend to use.
- Available host ports. In particular, ports `80` and `443` belong to the reverse proxy.

The WSL Compose file has different services, paths, and settings. Review it before use; do not assume that changing path separators makes the main stack portable to every OS.

## First-time setup

1. Clone the repository and open a shell in its root directory.
2. Create a private environment file from the template:

   ```bash
   cp .env_example .env
   ```

3. Edit `.env`. Set the host paths for configuration and media (`CONFIG`, `MEDIA`, `TV`, `MOVIES`, and `VIDEOS`), the time zone (`TZ`), and the credentials or API keys required by the services you plan to run. Use real paths on the Docker host, not paths inside a container. Do not commit `.env`.
4. Check that the configured storage paths exist and that the container users can read or write them as required. Compose can create some bind-mount directories automatically, but ownership and permissions still need to be correct.
5. Review the Compose file before bringing the stack up. Confirm ports, hostnames, DNS, credentials, and external paths are appropriate for this machine.
6. Validate Compose configuration and start the services:

   ```bash
   docker compose config --quiet
   docker compose up -d --build
   ```

   The `--build` flag builds services with local Docker build contexts. Other services use images from their configured registries.
7. Check container state and investigate any service that did not start:

   ```bash
   docker compose ps
   docker compose logs --tail=100
   ```

The first launch may take time while Docker downloads images, builds local applications, creates directories, or initializes databases.

## Operating the stack

Run these commands from the directory containing `docker-compose.yml`:

```bash
# Start or reconcile the full stack
docker compose up -d

# Build local images and start/recreate services
docker compose up -d --build

# Start, update, or rebuild only selected services
docker compose up -d --build adventurebook adventurebook-api

# List running services
docker compose ps

# Follow logs for one service, or all services
docker compose logs -f sonarr
docker compose logs -f

# Restart one service
docker compose restart sonarr

# Stop the stack without removing its data
docker compose down
```

`docker compose down` removes the stack's containers and networks, not the host data in bind-mounted directories. Avoid `docker compose down -v` unless you explicitly intend to remove Compose-managed named volumes; volume removal can destroy persistent data.

For the optional portfolio test environment, use the `portfolio-test` Compose profile and consult the application tests in `config/portfolio-config/tests/` for the current test workflow.

## Networking and access

- The `nginx-proxy` service watches Docker for containers configured with virtual-host labels and routes HTTP/HTTPS traffic to them. `acme-companion` works with that proxy to manage certificates.
- Hostnames in Compose are configuration, not DNS. Public access also depends on DNS records, router/firewall rules, the proxy, and any Cloudflare Tunnel configuration.
- Several services publish ports directly on the Docker host. Review `ports:` in the Compose file and restrict access at the host firewall or network boundary as appropriate.
- Compose networks separate some service-to-service traffic. Services on an internal network are not necessarily reachable from your LAN or the public internet.
- The main stack includes both a reverse proxy and a Cloudflare tunnel. Confirm which entry points are intentional before exposing services.

## Data and backups

Most durable state is stored outside the containers in host bind mounts, commonly below the directory selected by `CONFIG`. Media and other large files use separate host paths. Adventure Book uploads and its runtime entry store are also persisted on the host. Unpublished Adventure Book gallery drafts expire after 24 hours; published gallery files and entries remain in their persistent locations.

Back up, at minimum:

- The `.env` file, stored securely and separately from public source control.
- The configured service-data and application directories.
- Databases and application-specific data using a method appropriate to each service; a live filesystem copy is not always a consistent database backup.
- Media and any other content stored outside the repository.
- Any Compose-managed named volumes used by the deployment variant you run.

Keep a copy of the Compose files and a record of host paths and required secrets alongside the backup plan. Periodically test restoring data; a backup that has never been restored is unverified.

## Security notes

- Treat `.env`, API keys, tokens, passwords, database files, VPN configurations, and backups as secrets. Store them outside Git and limit host filesystem access.
- Review every published port and public hostname. A service being part of this stack does not mean it is safe to expose to the internet.
- The reverse proxy, Watchtower, Dozzle, Homepage, Glances, and other operational tools have access that can affect or reveal host/container state. The Docker socket in particular grants broad control over the Docker daemon; keep it mounted only where needed and protect access to those services.
- Adventure Book's website content API currently has no login/authentication. If the site is publicly reachable, visitors may be able to add entries and upload media. Do not treat the API as private.
- Watchtower is configured to update containers on a schedule. Automatic updates can introduce breaking changes; pin image versions and review update behavior when stability is more important than automatic upgrades.
- The Compose file is the source of truth for configured service exposure and credentials passed to containers. Review changes before deploying them.

## Troubleshooting

### A service is not running

```bash
docker compose ps
docker compose logs --tail=200 SERVICE
```

Check the service's health status, required environment variables, image availability, and whether its host paths exist and are writable.

### Compose reports missing variables or invalid configuration

Confirm that `.env` exists in the Compose project directory and that its required values are set. Then run:

```bash
docker compose config --quiet
```

Avoid sharing the expanded output of `docker compose config`: it can contain credentials interpolated from `.env`.

### A port is already in use

Check for another process or container bound to that port. The reverse proxy needs `80` and `443`; several application interfaces also publish their own ports. Change the mapping only after checking dependent services and firewall rules.

### A bind-mounted directory has permission errors

Verify the host path and its owner/group against the UID/GID configured for that container. LinuxServer.io containers commonly use `PUID` and `PGID`; other images may use different users. Do not solve permission errors by making sensitive data world-writable.

### A website returns a gateway error

Check that the target application is running and listening on the port configured by its `VIRTUAL_PORT` or proxy setup, then inspect both application and `nginx-proxy` logs:

```bash
docker compose logs --tail=200 SERVICE nginx-proxy
```

Also verify the service is attached to the proxy network and that its health check, if configured, is passing.

## Building and publishing images

Some services are built from source in this repository rather than pulled as prebuilt images. `docker compose up -d --build` builds local Compose services.

The helper script builds and pushes images to the configured private registry:

```bash
./build-and-push-images.sh IMAGE_NAME [IMAGE_NAME ...]
```

For each name, it expects a build context at `config/IMAGE_NAME-config/` with a Docker build target named `runner`. It tags the image with a timestamp and `latest`, then pushes both tags to `reg.levimclean.world`. Use it only for projects that satisfy those assumptions and when authenticated to the registry.