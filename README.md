# FileSure company search

[Open the live directory](https://company-finder-lt26.zippyaura65.chatgpt.site/)

Search the 600 fictional companies supplied for the FileSure project. The source file has 600 different CINs, 424 distinct registered names and 90 records with a former name. A name alone can identify more than one business. Each result shows its CIN, state, status, incorporation date and paid-up capital.

## Try it

| Search | What to check |
| --- | --- |
| `Manhtan Logistcs` | Seven similar registrations, even with a swapped letter and an omission. Select Telangana to isolate the two with the same registered name. |
| `Everlyne Fods` | Quillon Agro India Private Limited, formerly Everline Foods Pvt Ltd. |
| `Rangoliya Steels Private Limited` | Three former names appear before a similar current name. |
| `U91543WB1991PTC100419` | A possible CIN match is flagged for verification. The correct number ends in 411. |
| `100411` | Find the same registration by its last six digits. |
| `Everline Foods Pvt Ltd` with Gujarat selected | Clear the filter to recover a match without retyping the query. |

Select a company to see related registrations. Use the bookmark to keep a shortlist on your device. Press `/` to focus the search box and Escape to close a dialog.

## Run and test

Use Node.js 20 or newer. No package installation or build is required.

```sh
npm start
```

Open [localhost on port 8080](http://127.0.0.1:8080). The page uses ES modules and fetches the CSV, so serve it over HTTP. To deploy it elsewhere, publish the contents of `dist/` as a static website. Its files are the editable application source. Keep tests and chat exports outside that directory.

```sh
npm test
```

The Node test suite checks every number, current name and former name, including duplicate registrations. It also tests a changed digit for each CIN, a missing letter in each distinct name, all 40 state/status combinations, ordering, invalid data and empty queries.

## How a search works

1. `dist/directory.js` reads the unmodified CSV, checks the columns and rejects missing or duplicate CINs.
2. `dist/search.js` builds a small in-memory index. It stores literal names separately from versions with standardised punctuation, spacing and legal suffixes. Current and former names are scored independently. A CIN is the record key.
3. An exact spelling has priority. The next matches use abbreviations, core words, prefixes and finally close spellings. A bounded edit-distance calculation treats adjacent letter swaps as one edit. Short CIN fragments require an exact substring. A nearly complete CIN may differ by up to two edits and is labelled as a possible match.
4. The state and status filters apply together. A stable sort uses the incorporation date and CIN to break ties. `dist/app.js` renders 12 results at a time, updates the URL for sharing and keeps saved CINs in local storage.
5. An empty query browses all records. A filter conflict offers to clear filters. Queries longer than 160 characters get a length hint.

## A ranking issue found during testing

The first implementation removed punctuation before checking for exact matches. That made `Aarohan Infra (India) Private Limited` in West Bengal tie with `Aarohan Infra India Private Limited` in Rajasthan. The newer registration won both searches. The search now checks the literal spelling first. The regression test checks both orders and keeps both records visible.

## Scope

A single small CSV fits in the browser and needs only one data request. This makes the demo simple to deploy and avoids a database cold start. It also exposes the full fictional dataset to visitors. For a national registry or restricted records, use server-side indexing, access controls and pagination. These sample records should not be used for official verification.

Inter is bundled locally under the [SIL Open Font License](dist/assets/inter-license.txt).
