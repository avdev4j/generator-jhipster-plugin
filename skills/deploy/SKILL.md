---
name: deploy
description: Generate Docker Compose, Kubernetes or CI/CD pipeline files for JHipster applications, without the generator's interactive prompts. Use when the user asks to containerize, deploy, run several JHipster apps together, or add a CI pipeline (GitHub Actions, GitLab CI, Jenkins, Azure, CircleCI).
argument-hint: "[docker-compose | kubernetes | ci-cd <provider>]"
---

# Deployment and CI/CD files

`jhipster docker-compose`, `jhipster kubernetes` and `jhipster ci-cd` ask their questions interactively, and agents can't answer prompts (a prompt fails at once). Give the answers up front instead, as shown below. These commands write configuration only: they don't build images, start containers or push anything. Building and running stay with the user, or with your shell once the user agrees.

Start with `git status --short` in every application involved, so the user can review what the generator changes.

## CI/CD pipeline (one application)

Run in the application folder. Providers: `github`, `gitlab`, `jenkins`, `azure`, `travis`, `circle`.

```bash
jhipster ci-cd github --defaults --force
```

`--defaults` skips the optional integrations (Sonar, Docker publish, Snyk, Heroku, Artifactory, Cypress Dashboard). If the user wants some, tell them to run `jhipster ci-cd <provider>` themselves and pick them in the prompt; don't guess their URLs or keys. Never pass `--skip-git` (JHipster 9 rejects it here).

## Docker Compose (one or several applications)

A monolith already has `src/main/docker/app.yml` and the service files (`postgresql.yml` and so on): `docker compose -f src/main/docker/app.yml up -d` after building the image is often all a single app needs. Use the generator for several apps, a gateway with microservices, or monitoring.

1. Create a deployment folder next to the applications, for example `docker-compose/` beside `gateway/` and `store/`.
2. Write its `.yo-rc.json` with the answers, using your file edit tool (the plugin refuses shell writes to any `.yo-rc.json`). With a `.yo-rc.json` present the generator asks nothing:

   ```json
   {
     "generator-jhipster": {
       "deploymentType": "docker-compose",
       "directoryPath": "../",
       "appsFolders": ["gateway", "store"],
       "clusteredDbApps": [],
       "monitoring": "no",
       "serviceDiscoveryType": "consul"
     }
   }
   ```

   `appsFolders` are folder names under `directoryPath`, each with its own `.yo-rc.json`. `monitoring` is `no` or `prometheus`. `serviceDiscoveryType` must match the applications (`consul`, `eureka` or `no`); leave it out for a monolith.

3. Generate, in the deployment folder:

   ```bash
   jhipster docker-compose --force
   ```

It writes `docker-compose.yml` (plus `central-server-config/` and the registry service with service discovery) and a `README-DOCKER-COMPOSE.md`. It also stores a generated `jwtSecretKey` in the deployment `.yo-rc.json`: tell the user before they commit it.

## Kubernetes

Same pattern, in a `kubernetes/` folder:

```json
{
  "generator-jhipster": {
    "deploymentType": "kubernetes",
    "directoryPath": "../",
    "appsFolders": ["gateway", "store"],
    "clusteredDbApps": [],
    "monitoring": "no",
    "serviceDiscoveryType": "consul",
    "kubernetesNamespace": "default",
    "dockerRepositoryName": "",
    "dockerPushCommand": "docker push",
    "kubernetesServiceType": "LoadBalancer",
    "kubernetesUseDynamicStorage": false,
    "istio": false
  }
}
```

```bash
jhipster kubernetes --force
```

It writes one `<app>-k8s/` folder per application, `kustomization.yml`, `skaffold.yml`, `kubectl-apply.sh` and `K8S-README.md`. Ask the user for the namespace, the image registry (`dockerRepositoryName`, empty for local images) and the service type (`LoadBalancer`, `NodePort` or `Ingress`, which also needs `ingressDomain` and `ingressType`) rather than inventing them.

The option names and values match the JDL `deployment` block (https://www.jhipster.tech/jdl/deployments). Check one with `jhipster describe --config <name>` when unsure.

## Afterwards

- Run `git status --short` in each application: the deployment generators can rewrite files there (such as `.jhipster/*.json`). Show the user anything other than formatting.
- To change a deployment, edit its `.yo-rc.json` (the plugin allows that file, unlike an application's) and run the command again.
- Report what was written and the next commands from the generator's output: building images (`./mvnw -ntp -Pprod verify jib:dockerBuild` or the Gradle equivalent), `docker compose up -d`, `bash kubectl-apply.sh -f`. Don't run them unless the user asks.
