# Pilotaż „podrzucone błędy” (5.12.2026)

Specyfikacja: `compiler/SPEC-typy.md`, pkt 4. Skrypt: `node bench/mutants.ts`. Mutanty: `bench/mutants/mutants.json` (49 par „znajdź → zamień” na język). Wynik surowy: `2026-12-05T06-46-53-mutants.jsonl`.

Bazą są rozwiązania zadań 01–10 napisane przez modele według przewodników stylu: Python i TS z przebiegu z 4.12 (pełne adnotacje typów, czyste pod `mypy --strict` i `tsc --strict`), Klar z pilotażu Haiku (KLAR-PILOT.md, tylko z poprawioną regułą pojedynczego argumentu). Do każdej bazy wstawiłem ten sam błąd w trzech językach. 8 klas błędów ustaliłem przed pisaniem mutantów.

## Wynik: kto łapie błąd

Komórka: złapane przez kompilator / mutanty · złapane dopiero przez testy · nikt.

| Klasa błędu | Python (`mypy --strict`) | TypeScript (`tsc --strict`) | Klar |
| --- | --- | --- | --- |
| literówka w nazwie pola | 4/5 · t 1 | 5/5 | 5/5 |
| zły typ wartości | 10/10 | 10/10 | 10/10 |
| pominięty przypadek | 0/9 · t 9 | 1/9 · t 8 | 0/9 (+2 przez `examples`) · t 7 |
| zamienione argumenty | 0/4 · t 4 | 0/4 · t 4 | 0/4 (+1 przez `examples`) · t 3 |
| brak obsługi braku wartości | 4/5 · t 1 | 3/4 · t 1 | 5/5 |
| liczby całkowite a dziesiętne | 3/3 | 0/1 · t 1 | 3/3 |
| brak `return` na ścieżce | 6/9 · t 3 | 6/9 · t 3 | 8/8 |
| zła liczba argumentów | 4/4 | 2/4 · t 2 | 3/3 |
| **razem przed uruchomieniem** | **31/49 (63%)** | **27/46 (59%)** | **34/47 (72%)**, z `examples` **37/47 (79%)** |

Żaden błąd nie przeszedł niezauważony przez kompilator i testy naraz, bo ukryte testy są mocne. W prawdziwej pracy testów zwykle jest mniej, więc właśnie tu liczy się to, co łapie kompilator.

## Skąd przewaga Klar

- **Nieużyta wartość to błąd** (`E-TYPE-08`, reguła dodana w etapie 3): 4 z 8 mutantów „zgubiony `return`” Klar łapie tylko dzięki niej. Python i TS przyjmują `{"ok": False, ...}` albo `a - b;` jako zwykłą instrukcję. Bez tej reguły Klar miałby 4/8 w tej klasie i razem 30/47 (64%), czyli poziom Pythona.
- **`Int` i `Dec` to różne typy:** 2 mutanty liczbowe, których TS nie może złapać, bo ma jeden typ liczby. Python łapie je przez `int` i `float`.
- **`Option` zamiast `undefined` i indeksowania:** TS przepuścił `left[index]` bez `?? 0`, bo samo `--strict` nie włącza `noUncheckedIndexedAccess`. Ścieżka A ze SPEC.md to włącza, więc A złapałaby ten błąd.
- **Brak parametrów opcjonalnych i zmiennej liczby argumentów:** TS przyjął `join()` i `Math.max(x)` bez drugiego argumentu.
- **Bloki `examples`** złapały 3 błędy logiczne. To zasługa tego, że Haiku sam je napisał w 4 z 10 rozwiązań, nie systemu typów.

Gdzie Klar nie pomaga: pominięte przypadki i zamienione argumenty to błędy logiki. Nie łapie ich żaden kompilator, z jednym wyjątkiem: TS złapał usunięty `case "M"` dzięki sprawdzeniu `never` w `switch`. W Klar ten sam błąd ląduje w ramieniu `_` i łapią go dopiero `examples`. Wymuszone nazwy argumentów nie wykrywają zamiany, gdy model wpisze nazwy przy złych wartościach. Mogą jedynie jej zapobiegać, a tego ten pomiar nie mierzy.

## Wniosek

Na tym zestawie kompilator Klar łapie przed uruchomieniem 72% podrzuconych błędów (79% z `examples`). Python ze ścisłym `mypy` łapie 63%, TypeScript ze `--strict` 59%. Różnica bierze się głównie z czterech decyzji projektowych: nieużyta wartość jako błąd, osobne `Int` i `Dec`, `Option` zamiast `undefined` i brak parametrów opcjonalnych. Każdą z nich da się przenieść do ścieżki A jako regułę lintera (np. `no-unused-expressions` i `noUncheckedIndexedAccess`). To zgodne z planem awaryjnym ze SPEC.md.

## Ograniczenia

- Mutanty wymyśliłem ja, a reguła `E-TYPE-08` powstała w tym samym etapie. Klasy błędów były ustalone wcześniej, ale wybór miejsca w kodzie mógł nieświadomie sprzyjać Klar. Każdy mutant jest w `mutants.json`, więc łatwo go sprawdzić albo dopisać nowe.
- Bazy pisały różne modele: Py/TS subagent bez zapisanego modelu, Klar Haiku. Struktura kodu wpływa na to, co da się wykryć. Na przykład Python zapisał parę jako `list[int]` zamiast `tuple[int, int]`, więc `mypy` nie złapał indeksu 2.
- 47–49 mutantów to mała próba. Pojedynczy mutant zmienia wynik o ~2 punkty procentowe.
- Python i TS mają 1 i 3 mutanty bez wersji (`n/a`, powody w pliku). Klar ma 2.
