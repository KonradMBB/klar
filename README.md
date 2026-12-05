# Klar

Eksperymentalny język programowania dla AI. Dokument projektowy: [SPEC.md](SPEC.md).

## Co tu jest

| Ścieżka | Zawartość |
| --- | --- |
| `spec/klar-core.md` | rdzeń specyfikacji Klar (to dostaje model w kontekście), ≤ 5 tys. tokenów |
| `compiler/` | minimalny kompilator Klar → JS (bez sprawdzania typów), specyfikacja: `compiler/SPEC.md` |
| `bench/tasks/` | zadania benchmarku: treść, sygnatury, testy jawne i ukryte, wzorcowe rozwiązania |
| `bench/guides/` | przewodniki stylu Python i TypeScript o długości zbliżonej do specyfikacji Klar |
| `bench/results/` | wyniki przebiegów z modelem (pliki `.jsonl`) |

## Uruchomienie

Wymaga Node.js 22.18+ i Pythona 3.10+.

```bash
npm install
```

Sprawdzenie zadań i testów na wzorcowych rozwiązaniach (bez modelu, za darmo):

```bash
npm run bench
```

Pomiar z modelem (potrzebny dostęp do Claude API: `ant auth login` albo zmienna `ANTHROPIC_API_KEY`; to kosztuje):

```bash
npm run bench -- --live --runs 5
```

Opcje: `--model`, `--effort`, `--runs`, `--max-rounds`, `--tasks 01,02`, `--variants python,typescript`, `--concurrency`.

Tabela z ostatniego zapisanego przebiegu:

```bash
npm run report
```

Kompilator Klar: testy, kompilacja pliku i wywołanie funkcji:

```bash
node compiler/test/run.ts
```

```bash
node compiler/klarc.ts run bench/tasks/01-transfer/ref.klar transfer '{"id":"a","balance_cents":100}' '{"id":"b","balance_cents":0}' 30
```

Wariant `klar` w benchmarku obejmuje zadania 01–10 i 21–30 (z efektami).

Podrzucone błędy (ten sam błąd w Pythonie, TS i Klar; kto go łapie: kompilator, testy czy nikt):

```bash
node bench/mutants.ts
```

Kontrola długości specyfikacji i przewodników:

```bash
npm run spec:check
```
