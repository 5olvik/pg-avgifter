# Norske nettavgifter

[rates.json](rates.json) inneholder standardsatser for norske husholdninger. Året starter ved midnatt i Norge 1. januar. Elavgift og Enova-påslag er oppgitt i øre/kWh før mva. Merverdiavgiften er i prosent. Nettselskapets egne satser, strømavtale og lokale fritak håndteres separat.

## Kilder og kontroll

Startverdien for elavgiften i 2027 kommer fra [Finansdepartementets avgiftstabell for 2027](https://www.regjeringen.no/no/tema/okonomi-og-budsjett/skatter-og-avgifter/skatte-og-avgiftssatser/avgiftssatser-2027/id3173439/). Den beholdes mens vi venter på den tilsvarende årstabellen hos Skatteetaten.

Den daglige jobben leser Skatteetatens ordinære satser for [elektrisk kraft](https://www.skatteetaten.no/satser/elektrisk-kraft/) og [merverdiavgift](https://www.skatteetaten.no/satser/merverdiavgift/) for inneværende og kommende år. Den sjekker husholdningspåslaget mot [forskrift om Energifondet § 3](https://lovdata.no/dokument/SF/forskrift/2001-12-10-1377). [checks.json](checks.json) viser månedens observasjoner. En tom verdi betyr at ønsket år ikke er publisert i den tabellen.

Jobben legger automatisk til ett nytt år når årstall, enheter og alle satsene er kontrollert og testene består. Ved motstridende data, store endringer, endret Enova-påslag eller flere perioder må en vedlikeholder kontrollere ikrafttredelsen. Ved retting økes `revision`. En datofestet endring midt i året krever støtte i klienten før publisering. Tidligere verdier beholdes ved feil.

Kjør `node --test` og `node update.mjs` med Node.js 22 eller nyere for å kontrollere manuelt. Ingen kundeopplysninger brukes.
