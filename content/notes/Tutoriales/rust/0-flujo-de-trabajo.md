---
title: 0. Flujo de trabajo de un issue a main
tags:
  - git
  - github
  - workflow
  - tutorial
---

La presente nota describe el flujo que se repite en cada tutorial de la serie,
desde tomar un issue de [Aquarela](https://github.com/aquarelahq/aquarela)
hasta tener el cambio en `main`. Cada tutorial enlaza aquí en vez de repetir
estos pasos.

El flujo sigue el
[CONTRIBUTING.md](https://github.com/aquarelahq/aquarela/blob/main/CONTRIBUTING.md)
del repositorio. Los comandos usan `git` y la CLI de GitHub, `gh`.

El contenido se distribuye entonces de la siguiente manera.

1. [El ciclo de un cambio](#1-el-ciclo-de-un-cambio)
2. [Creación de la rama](#2-creación-de-la-rama)
3. [Commits con Conventional Commits](#3-commits-con-conventional-commits)
4. [Actualización del changelog y el roadmap](#4-actualización-del-changelog-y-el-roadmap)
5. [Apertura del pull request](#5-apertura-del-pull-request)
6. [Merge y vuelta a main](#6-merge-y-vuelta-a-main)
7. [Preguntas de entrevista](#7-preguntas-de-entrevista)

## 1. El ciclo de un cambio

Cada cambio pasa por los mismos pasos.

```text
issue  →  rama  →  commits  →  pull request  →  CI  →  squash merge  →  main
```

`main` está protegida. Nadie, ni el dueño del repositorio, puede hacer push
directo a ella. Todo entra por un pull request cuyos checks pasaron.

| Check   | Qué revisa                                             |
| ------- | ------------------------------------------------------ |
| `web`   | Que la app web compile                                 |
| `core`  | Formato, clippy y pruebas del código Rust              |
| `title` | Que el título del PR siga Conventional Commits         |
| `size`  | Que el PR cambie menos de 400 líneas                   |

## 2. Creación de la rama

Parta siempre de un `main` actualizado.

```bash
git switch main
git pull
git switch -c feat/core-skeleton
```

El nombre de la rama es `tipo/descripcion-corta`, con el mismo tipo que llevará
el commit.

- `feat/core-skeleton` : una funcionalidad nueva
- `fix/zoom-on-safari` : un bug
- `docs/export-formats` : solo documentación

Para ver en qué rama está use `git status` o `git branch`.

## 3. Commits con Conventional Commits

Cada commit sigue el formato `tipo(scope): descripción`, en inglés, en
imperativo y en minúsculas.

```bash
git add core
git commit -m "feat(core): add axum server skeleton"
```

| Tipo       | Para qué                                |
| ---------- | --------------------------------------- |
| `feat`     | Una funcionalidad nueva                 |
| `fix`      | Un bug                                  |
| `docs`     | Solo documentación                      |
| `refactor` | Cambio de código sin cambiar lo que hace |
| `test`     | Pruebas                                 |
| `build`    | Dependencias y build                    |
| `ci`       | GitHub Actions                          |
| `chore`    | Lo demás, como releases                 |

El scope es la parte del repositorio que se toca, `core`, `web` o `deploy`.

Puede hacer varios commits en la rama, porque al final el merge con squash los
junta en uno solo.

## 4. Actualización del changelog y el roadmap

Antes de abrir el PR deje registrado el cambio.

- En `CHANGELOG.md` agregue una línea bajo `[Unreleased]`, en la sección que
  corresponda (`### Added`, `### Changed` o `### Fixed`).
- En `ROADMAP.md` marque `[x]` el ítem si el cambio lo termina.

```bash
git add CHANGELOG.md ROADMAP.md
git commit -m "docs: update changelog and roadmap"
```

## 5. Apertura del pull request

Suba la rama y abra el PR.

```bash
git push -u origin feat/core-skeleton
gh pr create
```

`gh pr create` pregunta el título y abre el editor con la plantilla del PR.

- **Título.** Sigue el mismo formato del commit, `feat(core): add axum server
  skeleton`, porque se vuelve el commit en `main`.
- **Cuerpo.** Escriba `Fixes #3` con el número del issue, para que el issue se
  cierre solo al mergear. Luego marque las casillas de la plantilla.

Para seguir los checks desde la terminal use

```bash
gh pr checks --watch
```

Si un check falla, corrija en la misma rama, haga commit y push. El PR se
actualiza solo y los checks vuelven a correr.

```bash
git commit -am "fix(core): satisfy clippy"
git push
```

## 6. Merge y vuelta a main

Con todos los checks en verde, mergee con squash.

```bash
gh pr merge --squash --delete-branch
```

- `--squash` junta todos los commits de la rama en uno, con el título del PR
- `--delete-branch` borra la rama en GitHub y en local

Al final vuelva a `main` y actualícela.

```bash
git switch main
git pull
git log --oneline -3
```

```text
a1b2c3d feat(core): add axum server skeleton (#11)
a6352c3 docs: link roadmap items to v0.1 issues (#10)
...
```

El número entre paréntesis es el del PR. Con esto el issue queda cerrado y puede
pasar al siguiente tutorial.

## 7. Preguntas de entrevista

- **¿Por qué proteger `main` si uno trabaja solo?**\
  Obliga a que todo pase por CI, así `main` siempre compila y pasa las pruebas.
- **¿Qué ventaja tiene el merge con squash?**\
  Cada PR queda como un solo commit en `main`, con un historial limpio y fácil
  de revertir.
- **¿Para qué sirve Conventional Commits?**\
  Hace el historial legible y permite generar el changelog y decidir la versión
  de forma automática.
- **¿Qué hace `Fixes #3` en un pull request?**\
  Enlaza el PR al issue y lo cierra cuando el PR se mergea en `main`.
- **¿Por qué limitar el tamaño de un pull request?**\
  La calidad de la revisión cae pasadas las 200 a 400 líneas.
