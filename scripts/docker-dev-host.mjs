/**
 * Hostname/IP to reach ports published by Compose from inside the dev container.
 * Override with BB_DEV_DOCKER_HOST (e.g. host.docker.internal on Docker Desktop).
 */
export function dockerDevHost() {
  if (process.env.BB_DEV_DOCKER_HOST) {
    return process.env.BB_DEV_DOCKER_HOST;
  }
  // Default bridge gateway when using docker-outside-of-docker (dev container → host engine).
  return "172.17.0.1";
}