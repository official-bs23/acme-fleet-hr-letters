# Submission

Fill this in, commit it, and send your repo link to the trainer. The trainer copies the YAML block below into the module's learner list.

## About you and the project

| | |
|---|---|
| Name | <your name, as it should appear on the scoreboard> |
| Repo | <https://github.com/owner/name> (public) |
| Project | <project-1, project-2 or project-3> |
| Track | <code> |
| Stack | <your stack, and the folder of each part> |

## For the learner list

Keep two spaces of indentation. Use `stack` for one app at the repo root, or `parts` for apps in folders.

```yaml
  - name: <your name>
    repo: <owner/name>
    project: <project-1, project-2 or project-3>
    track: <code>
    stack: <one permitted stack name, or replace this line with parts>
```

## Permitted stack names (short list)

| Kind | Names |
|---|---|
| Back end | node (express, nestjs), dotnet (asp.net, c#), php (laravel, symfony), go, rust, python (django, flask, fastapi), java (spring-boot), kotlin |
| Web | react (nextjs), vue (nuxt), angular, static (html) |
| Mobile | react-native (expo), flutter, android, ios (swift) |
| QA automation | playwright, cypress |

Back-end stacks must commit an OpenAPI document, for example docs/api/openapi.yaml.

## Before you send it

- [ ] The repo is public and the last commit is before the deadline.
- [ ] _bmad/ is committed and every business document names its BMAD agent.
- [ ] No <...> template line is left in aidlc-docs/ or README.md.
- [ ] README.md explains setup, usage and tests.
- [ ] Tests pass locally; no .env or secret is committed.
