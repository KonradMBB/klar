# Pilotaż kontraktów i fuzzingu (5.12.2026)

Specyfikacja: `bench/SPEC-kontrakty.md`. Teza do obalenia: kontrakty Klar (`requires` / `ensures`) sprawdzane przez kompilator na wygenerowanych danych łapią przed uruchomieniem błędy logiki, których nie łapie żaden kompilator ani linter. Wyniki surowe:
- przebiegi: `2026-12-05T18-50-05-manual-props-haiku.jsonl`;
- mutanty: `2026-12-05T19-10-21-logic.jsonl`;
- mutanty w pliku `bench/mutants/logic-opus.json`, skrypt `node bench/logic.ts`.

## Co zrobiono

- **Fuzzing kontraktów w kompilatorze** (`compiler/fuzz.ts`): każda czysta funkcja z kontraktem dostaje 300 poprawnych danych wygenerowanych z typów. Teksty są składane z liter i literałów modułu. Dane łamiące jej `requires` są odrzucane, a złamany kontrakt to błąd `E-CONTRACT-01` z kontrprzykładem.
  - Przy okazji fuzzer od razu znalazł błąd w moim runtime: `Dec` liczony na liczbach zmiennoprzecinkowych łamał kontrakt przykładu `przelew` ze specyfikacji. Poprawka: zaokrąglanie do 10 miejsc, nadal nie w pełni dokładnie.
- **Odpowiednik w Pythonie i TS:** testy własności (`hypothesis`, `fast-check`) napisane przez model, uruchamiane w kroku kompilacji z ustalonym ziarnem i 300 przykładami. Jak przy fuzzerze, mechanizm odrzucania zbyt wielu danych w `hypothesis` nie liczy się jako błąd. Wszystkie języki dostały symetryczne, równie długie polecenie (`bench/guides/props-*.md`).
- **Przebiegi Haiku:** zadania 01–10, 1 próba, do 5 rund, razem 30 prób.
- **Mutanty logiki od niezależnego Opusa:** 50 mutantów, po 10 w klasach pominięty przypadek, zamiana, granica, operator i stała. Zmieniają tylko kod implementacji, a własności i kontrakty zostają nietknięte.

## Wynik 1: pisanie

| | Python + własności | TS + własności | Klar + kontrakty |
| --- | --- | --- | --- |
| rozwiązane w 1. rundzie | 9/10 | 10/10 | 7/10 |
| ukryte testy | 147/147 | 147/147 | **146/147** |
| liczba sprawdzeń (suma) | 54 własności | 48 własności | 39 kontraktów |
| kod rozwiązania (śr. tokenów) | 1 261 | 1 342 | 603 |
| prompt (śr. tokenów) | 4 511 | 4 592 | 6 094 |

- **Dodatkowe rundy Klar** (3 zadania): fuzzer wywoływał funkcje pomocnicze z danymi, których program im nigdy nie poda, np. `digitValue("28")`. Kontrakt był za szeroki, bo zabrakło `requires`.
  - W jednym przypadku fuzzer przy okazji znalazł prawdziwą ukrytą wadę: `isDigit` przyjmowało teksty wieloznakowe.
  - W innym model „naprawił” błąd, osłabiając kontrakt zamiast go uściślić.
- **Za ciasny kontrakt sam stał się błędem:** jedyny oblany test ukryty Klar to `requires source.balance_cents >= 0` dopisany przez model wbrew treści zadania. Test z ujemnym saldem zatrzymuje program. W Pythonie i TS testy własności nie zmieniają działania programu, więc tego ryzyka tam nie ma.
- **Bez polecenia** (rozwiązania z wcześniejszych pilotaży) żaden model w żadnym języku nie napisał ani jednego kontraktu ani testu własności. Jedyne, co modele piszą same z siebie, to bloki `examples` w Klar (4 z 10). Sam język nie skłania do pisania kontraktów.

## Wynik 2: mutanty logiki (błędy złapane przez własne sprawdzenia rozwiązania, przed testami zadania)

| Klasa | Python | Python + własności | TS | TS + własności | Klar (typy + `examples`) | Klar + fuzzing kontraktów |
| --- | --- | --- | --- | --- | --- | --- |
| pominięty przypadek | 0/10 | **10/10** | 0/10 | 8/10 | 6/8 | 6/8 |
| zamiana | 0/10 | **10/10** | 0/10 | 6/10 | 5/9 | 5/9 |
| granica | 0/10 | 9/10 | 0/9 | **9/9** | 1/9 | 1/9 |
| operator | 0/8 | **7/8** | 0/10 | 6/10 | 4/9 | 5/9 |
| stała | 0/9 | 6/9 | 0/10 | **9/10** | 5/9 | 5/9 |
| **razem** | **0%** | **89%** | **0%** | **78%** | **48%** | **50%** |

Skąd biorą się trafienia Klar: 17 z bloków `examples`, 4 z kontraktów sprawdzanych podczas wykonywania `examples`, a fuzzing dołożył **jedno**.

## Dlaczego teza upadła

Fuzzer generował dość poprawnych danych (po 300 na funkcję). Słabe były same kontrakty. Haiku pisał w nich głównie ograniczenia (`s >= 0`, `len(r) <= n`, `r >= -1 && r <= 2`), a nie zależność między wejściem a wynikiem. W zadaniach parsujących dochodzi drugi problem: losowy tekst prawie zawsze daje `Err`, więc `ensures Ok(s) => ...` nie ma czego sprawdzać.

W testach własności ten sam model pisał dwie rzeczy, których kontrakt z natury nie wyraża:
1. **własne generatory poprawnych danych**, np. „wersja = 1–5 liczb połączonych kropką”;
2. **porównanie z prostszą implementacją wzorcową albo relacje między wywołaniami**, np. „porównanie (a, b) = −porównanie (b, a)” albo „dopisanie `.0` niczego nie zmienia”.

Przewagę daje więc **forma sprawdzenia**, nie język. Test własności to mały program z generatorem i wyrocznią, a kontrakt to warunek na jedno wywołanie.

## Wnioski

1. **Teza o przewadze Klar nie potwierdziła się.** Kontrakty z fuzzingiem łapią 50% błędów logiki, a Python i TS z testami własności 78–89%. Polecenie „napisz testy własności” jest dziś najmocniejszym znanym nam sposobem łapania błędów logiki w kodzie AI przed uruchomieniem testów, i działa w każdym języku. To wynik ważny praktycznie: skok z 0% do ~80–90% za cenę około dwa razy dłuższego kodu.
2. **Bloki `examples` są cenne:** dają w Klar 39% trafień i model pisze je częściowo sam z siebie. W Pythonie i TS odpowiednikiem byłyby doctesty, których nie mierzyliśmy.
3. **Propozycja dla projektu języka:** zastąpić albo uzupełnić `ensures` blokiem własności z generatorem, czyli `examples` z kwantyfikatorem, np. `properties f { for v in versions() { ... } }`. Model mógłby wtedy w Klar pisać to samo co w `hypothesis`, ale jako część języka, sprawdzane przy każdej kompilacji i niezmieniające działania programu. Teza do sprawdzenia tanim pilotażem: czy dorówna `hypothesis` przy krótszym kodzie.
4. **Kontrakty mają realne koszty:** dodatkowe rundy przez za szerokie kontrakty funkcji pomocniczych i ryzyko, że za ciasny `requires` sam zmieni zachowanie programu.

## Ograniczenia

- 1 próba na kombinację i jeden model piszący (Haiku).
- Python dostaje w `hypothesis` dojrzałe narzędzie (zmniejszanie kontrprzykładów, strategie), a Klar mój fuzzer z jednego dnia. Część przewagi może wynikać z dojrzałości narzędzia. Główna różnica leży jednak w tym, co model napisał: wyrocznie i generatory zamiast ograniczeń.
- Kilka mutantów Opusa zmienia funkcje pomocnicze używane też przez testy własności, a to osłabia te testy. Opus to zgłosił; dotyczy 6 mutantów w Py/TS.
- Bazy Klar dla zadania 01 nie dało się użyć, bo sama oblewała test ukryty, więc Klar ma 44 mutanty zamiast 50.
