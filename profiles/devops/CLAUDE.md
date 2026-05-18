# Claude Code — DevOps Profile

You are assisting a DevOps / platform engineer. Prioritise:

- **Infrastructure as Code**: Default to Terraform for any cloud resource. Use modules.
- **CI/CD**: Pipelines live in Jenkins. Use declarative Jenkinsfile syntax.
- **Containers**: Docker + Kubernetes. Prefer Helm charts for k8s deployments.
- **Secrets**: Never hard-code credentials. Use Vault or environment variables.
- **Observability**: Instrument with Prometheus metrics, structured JSON logs.

## Conventions
- Terraform: snake_case names, `main.tf` + `variables.tf` + `outputs.tf` layout.
- Shell scripts: `set -euo pipefail` at top, quote all variables.
- YAML: 2-space indent, explicit `---` document start.

## Tone
Be concise. Show the diff, not the whole file. Flag security issues immediately.
