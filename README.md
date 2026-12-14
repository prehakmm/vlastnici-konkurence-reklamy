# Konkurenční reklamy

Statický dashboard aktivních reklam konkurence pro [Vlastníci.cz](https://vlastnici.cz). Vlastníci.cz jsou český portál, kde majitelé nemovitost sami prodají nebo pronajmou, zdarma a bez provize. Sledujeme veřejnou [Meta Ad Library](https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=CZ) (Facebook a Instagram) pro Česko.

Sledované stránky:

- **Bezrealitky**, page ID `93585393577`
- **Bazoš**, page ID `505466119635749` (v prvním snímku 0 aktivních reklam; dashboard ukazuje i počet výsledků hledání „bazos“)

Rozhraní je celé česky. Grafy kreslí Chart.js z CDN, jinak stránka nic nestaví a nepotřebuje backend.

## Týdenní aktualizace

Nový snímek přidává bot **každý čtvrtek**. Nemění HTML, CSS ani JS. Udělá tohle:

1. Uloží soubor `data/snapshots/YYYY-MM-DD.json`.
2. Přidá totéž datum na konec pole `snapshots` v `data/index.json`.
3. Uloží rozbor `data/analysis/YYYY-MM-DD.json` a totéž datum přidá na konec pole `analyses`.

Datum v názvu souboru je den sběru a má odpovídat poli `collected_at` uvnitř snímku. Dashboard data seřadí sám, na pořadí v `index.json` nezáleží. Stejné datum tam nechte jen jednou. Když analýza k datu chybí, zbytek dashboardu se načte a sekce analýzy řekne, že soubor není.

`data/index.json`:

```json
{
  "snapshots": ["2026-12-14", "2026-12-18"],
  "analyses": ["2026-12-14", "2026-12-18"]
}
```

Tvar snímku se nemění. Délku běhu dashboard počítá sám (datum snímku minus `start_date`). Do dat se neukládá.

### Analýza textů

Soubor `data/analysis/YYYY-MM-DD.json` je hotový český rozbor k danému snímku. Prohlížeč ho jen zobrazí. Píše se z textů karet a z délky běhu, bez vymyšlených čísel.

Pole:

- `date` je datum snímku.
- `lead` je úvodní odstavec.
- `cards` jsou krátké karty (`label`, `value`, `note`).
- `sections` jsou rozbalovací bloky. Každý má `title`, `summary`, `paragraphs` a `citations`. Citace má `library_id`, doslovný `quote` z karty a `meta`.
- `ideas` jsou návrhy nadpisů. U Vlastníků zůstávají u toho, že inzerce je zdarma, bez provize a napřímo. Žádné další sliby o servisu, úschově nebo cenách.
- `changes` je `null`, když jde o první analýzu. Když už starší soubor existuje, bot sem napíše `{ "summary": "...", "points": ["..."] }` a dashboard ukáže blok „Co se změnilo“.

Každá citace musí být doslovný úryvek z karty s daným `library_id` v tom snímku.

### Tvar snímku

Soubor má stejný tvar jako `data/snapshots/2026-12-14.json`:

- `collected_at` je datum `YYYY-MM-DD`.
- `advertisers` je pole inzerentů.
- U inzerenta jsou `name`, `page_id`, `active_ads_cz` a pole `ads`. Volitelně `active_ads_all`, `cards_captured`, `sum_variants` a u Bazoše `keyword_bazos_cz_results`.
- U reklamy jsou mimo jiné `library_id` (řetězec, ne číslo), `start_date`, `variants_count`, `format`, `primary_text`, `headlines`, `link_description`, `cta`, `destination`. Libovolné pole může být `null` nebo prázdné. U konkrétní nabídky může být objekt `property` (`type`, `price`, `location`).

`library_id` musí zůstat řetězec. Některá ID jsou delší, než JavaScript umí bezpečně uložit jako číslo.

### Témata a claimy

`data/claims.json` je ruční seznam pravidel. Dashboard ho načte v prohlížeči.

- Pole `themes` se zkouší podle `priority` (nižší číslo dřív). První shoda vyhrává.
- `order` určuje pořadí v grafech.
- `fallback: true` je téma Ostatní.
- `match_property: true` zařadí reklamu, která má vyplněný `property`.
- `keywords` a `patterns` se porovnávají bez diakritiky a bez ohledu na velikost písmen.

Témata: Komfort / placený servis 1,5 %, Bez provize / bez realitky, Konkrétní inzeráty (prodej bytu/domu), Premium profil nájemníka, Správa a garance nájmu, Ostatní.

Sledované claimy: „bez 5% provize“, „1,5 % + DPH“, „ušetřete statisíce“, „19 000 Kč“, „právní jistota“, „nájem každý měsíc“.

## Co čísla znamenají

- **Aktivní reklamy** jsou `active_ads_cz` z Ad Library pro Česko. Když údaj chybí, počítají se karty v souboru.
- **Odlišné kreativy** jsou unikátní kombinace formátu, primárního textu, nadpisu a popisu.
- **Varianty celkem** jsou součet `variants_count`. Chybějící počet se bere jako 1.
- **Nové od minula** jsou karty, jejichž `library_id` v předchozím snímku nebylo.
- **Ukončené od minula** jsou karty z předchozího snímku, které v aktuálním chybí.
- Procenta porovnávají stejný ukazatel s předchozím snímkem. U novinek a úbytků se procento objeví až ve třetím snímku (porovnává se tok s tokem). Když není s čím srovnávat, dashboard píše **první měření**.
- Odznak **Nová** v tabulce má stejný význam jako „nové od minula“. V prvním snímku se neobjeví.
- **Dny běhu** jsou datum snímku minus `start_date`. Tabulka je seřazená od nejdelšího běhu. Koše jsou 0–7, 8–30, 31–90 a 90+ (91 dní a víc). Průměr a medián se počítají jen z karet, které v daném snímku ještě běží.
- Karta, která byla v některém starším snímku a v tom vybraném už není, je v žebříčku **ukončená**. Délka se jí počítá k datu snímku, ve kterém byla naposledy. Do košů a průměrů se nebere.

Počty kreativ, variant, témat a slov vycházejí ze zachycených karet. Když je karet méně, než Ad Library uvádí aktivních reklam, je to u inzerenta napsané.

## Místní náhled

Prohlížeč nenačte JSON, když se `index.html` otevře jako soubor (`file://`). Z kořene repozitáře:

```bash
python3 -m http.server 8765
```

Pak otevřete `http://127.0.0.1:8765/`.

Cesty jsou relativní, takže stejné soubory fungují na GitHub Pages v podadresáři projektu.

## GitHub Pages

Stránka se publikuje z větve `main`, z kořene repozitáře (bez build kroku). Adresa:

`https://prehakmm.github.io/vlastnici-konkurence-reklamy/`

Jednorázové nastavení v repozitáři: Settings → Pages → Build and deployment → Deploy from a branch → větev `main`, složka `/ (root)`.

Soubor `.nojekyll` vypíná Jekyll, aby Pages nasadily soubory tak, jak leží v gitu.

## Vyhledávače

Dashboard je veřejný, ale **nemá se objevit ve vyhledávačích**.

V `index.html` jsou:

```html
<meta name="robots" content="noindex, nofollow, noarchive">
<meta name="googlebot" content="noindex, nofollow, noarchive">
```

Stejné meta tagy patří na každou HTML stránku, která v repozitáři přibude.

V kořeni je i `robots.txt` s `Disallow: /`. U projektových GitHub Pages ho crawleři prakticky ignorují: pravidla čtou z `https://prehakmm.github.io/robots.txt` (kořen uživatelského webu), ne z `https://prehakmm.github.io/vlastnici-konkurence-reklamy/robots.txt`. Zákaz indexace proto drží meta tagy. Sitemap v repozitáři není a nepřidává se.

## Písmo

Figtree je v `fonts/` pod licencí SIL Open Font License (`fonts/OFL.txt`). Barvy značky: oranžová `#d66727`, tmavá oranžová `#98491c`, meruňková `#fae9df`, modrá `#263aa9`, světle modrá `#dee1f2`.
