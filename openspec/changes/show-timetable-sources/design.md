# Design

## Context

- The timetable store already holds each provider's first and last date: every coverage response returns them. It also holds the provider of each stop.
- The import cuts all calendars to one end date, so the store does not know how far ahead a carrier publishes.
- `/sources` currently redirects to the landing page section `#zrodla`.

## Goals / Non-Goals

**Goals:** show dates from the running data, so the page needs no manual updates after a data build.

**Non-Goals:** a history of data builds, alerts about stale sources, and the carrier's own end date.

## Decisions

**1. A separate `GET /api/sources`.** It returns `{ provider, start, end, stops }` for each provider in the store, rail included. The store does not change while the server runs, so the result is computed once at startup. Alternative rejected: extending `/api/availability`, which the map calls with a rail filter and which would then carry data the map does not use.

**2. Names, links, areas and the official flag live in the web app,** next to the existing source links. The landing page, the map credits and the new page read the same list. A listed source that the API does not return is shown as unavailable.

**3. Carriers that are not included are a fixed list in the web app:** PKS Gdynia, PKS Słupsk, PKS Gdańsk, PKS Starogard Gdański, Gryf Kartuzy, PZTP Człuchów, city buses in Malbork, Starogard Gdański, Kościerzyna, Lębork, Chojnice and Kwidzyn, PKP Intercity, Arriva and FlixBus. The page gives the date of the list.

**4. The page uses the purpose-ui `Table`.** On phones it must be readable without scrolling the whole page sideways.

## Risks / Trade-offs

- [The list of missing carriers becomes outdated] → it carries its date; update it when a source is added.
- [Users read the last date as the end of the carrier's timetable] → the column is labelled "Available in the app until".
