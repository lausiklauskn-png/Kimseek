/*
 * SBKIM — Modul 23 UI — Rendezvous-Floating-Knopf (öffentlich, app-agnostisch)
 *
 * Das app-eigene UI-Stück zu Modul 23 (Rendezvous). Klaus' Festlegung
 * 2026-06-28: ein **eigener kleiner Floating-Knopf** (wie family's „🔌 Andock-
 * Tool" / wie Modul 22), **öffentlich** sichtbar (kein ?dev-Gate). Self-mountet
 * einen dezenten 🌐-Knopf, der ein Mini-Panel mit den drei Rendezvous-Gesten
 * öffnet:
 *   🌐 Mit dem Knotennetz verbinden   → SbkimRendezvous.connectAndAnnounce({createIdentity})
 *   👥 Wer ist im Raum?         → SbkimRendezvous.discover() → Karten + 🤝 Andocken
 *   🙋 Nur neu anmelden         → SbkimRendezvous.announce()
 *   🧬 nur verwandte: aus/an    → REINE Anzeige-Filter über die Karten-Liste
 *                                 (zentrierter Verwandtschafts-Score aus Modul 23,
 *                                 gatet NICHTS; Default aus). Pro Karte zeigt ein
 *                                 Badge „🧬 verwandt 0.72" vs „· verbunden …".
 *
 * Dieses UI-Modul wird — wie Modul 23 selbst — **byte-1:1 in jede PWA kopiert**.
 * Die App parametrisiert nur:
 *   SbkimRendezvousUI.init({ nodeName, createIdentity, prepareCorpus?, corner?, accent? })
 * - nodeName:       Anzeigename der eigenen Visitenkarte (z.B. "Mein Rezeptbuch").
 * - createIdentity: optional async () -> void; erzeugt die lebende Identität,
 *                   falls noch keine da ist (app-spezifisch, da Domänen-
 *                   Stichworte app-spezifisch sind). Fehlt sie + keine Identität,
 *                   meldet das Panel das ruhig (kein Throw).
 * - corner:         "bl" | "br" | "tl" | "tr" (Default "bl" = unten links).
 * - accent:         Akzentfarbe (Default greift CSS-Var --accent oder #6ee7d3).
 *
 * Komponiert ausschliesslich Modul 23 (SbkimRendezvous) — keine direkten
 * Aufrufe an Modul 02/03/05/05b. DOM-only, fail-soft, idempotent. Baut die
 * Elemente per createElement (keine innerHTML-Struktur) — stub- und real-DOM-fest.
 *
 * Public surface (window.SbkimRendezvousUI):
 *   init(opts) -> Promise<void>   (self-mount; idempotent)
 *   show() / hide() -> void
 *   isOpen() -> boolean
 *   _meta -> { version, mounted, open, nodeName, hasRendezvous, relatedOnly, identity }
 *
 * Verfassungstreu: alle Aktionen sind nutzer-ausgelöst (Knöpfe). Kein Dauer-
 * Piepser, kein Auto-Connect beim Laden (init mountet nur den Knopf).
 */
(function (global) {
  "use strict";

  var VERSION = "0.2";

  var cfg = { nodeName: "SBKIM-Knoten", createIdentity: null, dbSuffix: null, prepareCorpus: null, corner: "bl", accent: null, euOnly: false, lang: null };

  /* ---- Sprache ------------------------------------------------------------
   *
   * Klaus' Befund am 2026-09-14: seine Apps haben einen DE/EN-Schalter, dieses
   * Fenster hatte keinen. Wer die Seite auf Englisch stellte, bekam ein
   * deutsches Verbinden-Fenster mitten in einer englischen Seite.
   *
   * DER DEUTSCHE TEXT BLEIBT IM CODE, und Englisch ist die Abweichung davon.
   * `T("…")` nimmt den deutschen Satz und gibt die Uebersetzung zurueck, wenn
   * es eine gibt. Kein Schluessel-System: ein Schluessel und sein Text laufen
   * auseinander, sobald einer von beiden sich bewegt, und dann steht im
   * Fenster ein Schluessel. So bleibt der Satz im Code lesbar — und wer ihn
   * aendert, sieht sofort, was gesagt wird.
   *
   * FAIL-SOFT UND RUECKWAERTSKOMPATIBEL: fehlt ein Eintrag, bleibt es deutsch.
   * Das ist der Zustand vor dieser Aenderung — sechzehn Apps tragen dieses
   * Modul byte-1:1, und keine davon darf davon etwas merken, solange sie
   * nichts einstellt.
   *
   * ⚠ DER PREIS: aendert jemand einen deutschen Satz, faellt seine
   * Uebersetzung STILL auf Deutsch zurueck. Dagegen steht ein Waechter
   * (tests/smoke_bau23_sprache.mjs): jeder Woerterbuch-Schluessel MUSS im Code
   * vorkommen. Ohne ihn waere das Woerterbuch eine Sammlung von Saetzen, die
   * niemand mehr sieht.
   *
   * WOHER DIE SPRACHE KOMMT: `init({lang})` sagt es ausdruecklich; sonst
   * entscheidet `<html lang>`, das die Apps ohnehin setzen. Damit wirkt es in
   * jeder App sofort, ohne dass ihr Klebstoff etwas tun muss.
   */
  /* Das englische Woerterbuch. Schluessel ist der DEUTSCHE Satz, so wie er im
   * Code steht — kein Schluessel-System, siehe Begruendung unten bei T().
   *
   * Wer einen deutschen Satz aendert, aendert ihn HIER MIT. Sonst faellt seine
   * Uebersetzung still auf Deutsch zurueck; `tests/smoke_bau23_sprache.mjs`
   * faengt genau das. */
  var TEXTE = { en: {
      "   Server-loser Live-Cross-Knoten-Handshake — ihr seid verbunden.":
        "   Server-less live cross-node handshake — you are connected.",
      "  Dieses Fenster darfst du schließen und weiterarbeiten — nur die App-Seite offen lassen (eine ganz geschlossene Seite ist nicht erreichbar).":
        "  You may close this window and carry on working — just leave the app page open (a fully closed page cannot be reached).",
      "  — jetzt „🔎 Antwort holen“ drücken.":
        "  — now press “🔎 Fetch answer”.",
      " (nur hier vermerkt — die Datei selbst musst du aufbewahren).":
        " (noted here only — you have to keep the file itself).",
      " < 0.80 (kein Fehler, zu verschiedene Domänen).":
        " < 0.80 (not an error, the domains are too different).",
      " Fach/Fächer entfernt. Aktive Kennung unverändert: ":
        " drawer(s) removed. Active identifier unchanged: ",
      " Fach/Fächer …":
        " drawer(s) …",
      " Kennungs-Fächer belegt (":
        " identifier drawers in use (",
      " Knoten haben sich mit dir verbunden:":
        " nodes have connected to you:",
      " Knoten im Raum ist (im engen Maß) verwandt. Schalte „🧬 nur verwandte“ wieder auf „aus“, um alle zu sehen.":
        " nodes in the room are related (by the narrow measure). Set “🧬 related only” back to “off” to see them all.",
      " Knoten im Raum:":
        " nodes in the room:",
      " Knoten nach Passung zu deiner Frage (bester zuerst):":
        " nodes by fit to your question (best first):",
      " direkt — dort suchen, ohne zu warten.":
        " directly — search there without waiting.",
      " hat nicht geantwortet — ich frage den nächstbesten passenden Knoten (":
        " did not answer — I am asking the next best matching node (",
      " im Raum:":
        " in the room:",
      " offene Frage(n) erneut …":
        " open question(s) again …",
      " — warte auf Antwort (hole ich beim Öffnen ab).":
        " — waiting for an answer (I fetch it when you open this).",
      " — warte auf Antwort …":
        " — waiting for an answer …",
      "(kein Grund)":
        "(no reason given)",
      ") — Aufräumen behält das aktive.":
        ") — tidying up keeps the active one.",
      "). Fenster darf zu — nur die App-Seite offen lassen.":
        "). The window may close — just leave the app page open.",
      "<b style=\"color:#c7d2de\">🌐 Voll mitmachen</b> — einmal eine eigene Identität anlegen (bleibt in deinem Browser). Erst dann bist du auffindbar und kannst fragen &amp; dich verbinden. (Knopf „🌐 Mit dem Knotennetz verbinden“)":
        "<b style=\"color:#c7d2de\">🌐 Join in fully</b> — create an identity of your own once (it stays in your browser). Only then can you be found, ask questions &amp; connect. (button “🌐 Connect to the node network”)",
      "<b style=\"color:#c7d2de\">🔎 Nur stöbern</b> — anonym umsehen, wer im Raum ist. Kein Download, keine Identität, du wirst selbst nicht gefunden. (Knopf „👥 Wer ist im Raum?“)<br>":
        "<b style=\"color:#c7d2de\">🔎 Just browse</b> — look around anonymously and see who is in the room. No download, no identity, you are not found yourself. (button “👥 Who is in the room?”)<br>",
      "Aktives Fach BLEIBT: ":
        "Active drawer STAYS: ",
      "Alte Identitäts-Fächer entfernen, aktives behalten":
        "Remove old identity drawers, keep the active one",
      "Anderen Knoten antworten":
        "Answer other nodes",
      "Antworten konnte nicht eingeschaltet werden.":
        "Answering could not be switched on.",
      "App des Knotens öffnen (neuer Tab)":
        "Open the node's app (new tab)",
      "App öffnen (neuer Tab)":
        "Open app (new tab)",
      "Aufräumen ist in dieser Version noch nicht verfügbar (Modul 23 zu alt).":
        "Tidying up is not available in this version yet (module 23 too old).",
      "Ausblenden (kommt beim Neuladen zurück)":
        "Hide (comes back on reload)",
      "Beste Antwort automatisch holen":
        "Fetch the best answer automatically",
      "Das Siegel ist in dieser App nicht geladen.":
        "The seal is not loaded in this app.",
      "Das Siegel ließ sich nicht öffnen — bitte das Siegel-Abzeichen direkt anklicken.":
        "The seal would not open — please click the seal badge directly.",
      "Das ist keine lesbare JSON-Sicherung.":
        "That is not a readable JSON backup.",
      "Datei konnte nicht gelesen werden.":
        "The file could not be read.",
      "Den geteilten Alt-Speicher dieser Adresse leeren und neu im Raum anmelden — die eigene Kennung bleibt":
        "Empty this address's shared old storage and sign in to the room again — your own identifier stays",
      "Die beiden Passwörter sind nicht gleich.":
        "The two passwords do not match.",
      "Die lebende Karte des Netzes — zeigt in einem neuen Tab, wer gerade im Raum ist und was läuft":
        "The living map of the network — opens a new tab showing who is in the room right now and what is going on",
      "Dieser Browser kann keine Datei lesen (FileReader fehlt).":
        "This browser cannot read a file (FileReader missing).",
      "Ein Knoten hat sich verbunden — öffnen":
        "A node has connected — open",
      "Eine Räumung durch den Browser lässt sich nicht verhindern — nur unwahrscheinlicher machen (App auf den Startbildschirm legen) und der Verlust reparierbar halten (Sicherung).":
        "A browser clear-out cannot be prevented — only made less likely (put the app on the home screen) and the loss kept repairable (a backup).",
      "Eine neue Kennung ist NICHT dieselbe wie eine frühere — andere Knoten sehen dich danach als neuen Knoten.\n":
        "A new identifier is NOT the same as an earlier one — other nodes will see you as a new node afterwards.\n",
      "Einmal „🌐 Mit dem Knotennetz verbinden“ vervollständigt die Kennung — oder im Siegel Schritt 2 ":
        "One press of “🌐 Connect to the node network” completes the identifier — or step 2 in the seal, ",
      "Erst eine Datei wählen.":
        "Choose a file first.",
      "Erst einen Schlüssel eingeben, dann merken.":
        "Enter a key first, then remember it.",
      "Es wird nur deine öffentliche Visitenkarte (Spore) im Raum gezeigt — dein privater Schlüssel bleibt in diesem Browser.":
        "Only your public calling card (spore) is shown in the room — your private key stays in this browser.",
      "Frage einsprechen":
        "Speak your question",
      "Frage nach Bedeutung, z.B. kuchen …":
        "Ask by meaning, e.g. cake …",
      "Gemerkten Schlüssel holen":
        "Fetch the remembered key",
      "Gezielt diesen Knoten fragen":
        "Ask this node in particular",
      "Hast du eine Sicherung, spiel sie lieber ein.":
        "If you have a backup, better play that back in.",
      "Hier steht nur das Nötigste für den Alltag. Das ganze Werkzeug — Identität erzeugen, wechseln, sichern, zurückholen — liegt im Siegel.":
        "Only the everyday essentials stand here. The whole tool — create an identity, switch it, back it up, fetch it back — lives in the seal.",
      "Identität (eigene Schublade bleibt): ":
        "Identity (own drawer stays): ",
      "Identität vorhanden: ":
        "Identity present: ",
      "In diesem Browser ist für diese App noch KEINE Kennung hinterlegt.\n":
        "In this browser there is NO identifier stored for this app yet.\n",
      "In diesem Browser liegt schon eine Kennung. Einspielen ERSETZT sie durch die aus der Datei.\nDie jetzige Kennung ist danach weg — andere Knoten kennen wieder die alte.":
        "There is already an identifier in this browser. Playing a backup in REPLACES it with the one from the file.\nThe present identifier is gone afterwards — other nodes will know the old one again.",
      "Gesperrt: ":
        "Locked: ",
      "von dieser App abgeschaltet":
        "switched off by this app",
      "keine Maske geladen (Modul 25)":
        "no mask loaded (module 25)",
      "keine Namensliste für die Maske":
        "no list of names for the mask",
      "Match-Modul ohne Maske":
        "match module without a mask",
      "KI bewertet die Antworten (eigener Schlüssel)":
        "An AI judges the answers (your own key)",
      " ⚠ unbestätigt (nicht unterschrieben)":
        " ⚠ unconfirmed (not signed)",
      "⚠ Derselbe Name noch ":
        "⚠ The same name appears ",
      "× im Raum, mit anderer Kennung — der Name ist nicht geprüft.":
        " more time(s) in the room, with another identifier — the name is not verified.",
      "✓ Bedeutung passt zur Beschreibung":
        "✓ Meaning matches the description",
      "⚠ Bedeutung passt nicht zur Beschreibung — kein Vorrang":
        "⚠ Meaning does not match the description — no priority",
      "· Bedeutung aus Inhalten, nicht nachprüfbar":
        "· Meaning computed from content, cannot be checked",
      "· Herkunft der Bedeutung nicht angegeben, nicht nachprüfbar":
        "· Origin of the meaning not stated, cannot be checked",
      "· Bedeutung nicht geprüft":
        "· Meaning not checked",
      "Bedeutungs-Vektor aus dem Text nachgerechnet (S2)":
        "Meaning vector recomputed from the text (S2)",
      "🤝 empfohlen von ":
        "🤝 recommended by ",
      " (über ":
        " (via ",
      " weiteren Schritt)":
        " more step)",
      "🤝 Netzadmin":
        "🤝 Network admin",
      "🤝 Empfehlen":
        "🤝 Recommend",
      "Diese Kennung empfehlen, als Kontakt merken oder die Empfehlung widerrufen":
        "Recommend this identifier, keep it as a contact, or revoke the recommendation",
      "… Sicherheitsnummer wird berechnet":
        "… computing the safety number",
      "Sicherheitsnummer: ":
        "Safety number: ",
      "Vergleicht diese Nummer auf einem zweiten Weg (Telefon, persönlich). Die andere App zeigt dieselbe Nummer, wenn die Karte wirklich zu der Person gehört, die ihr kennt.":
        "Compare this number over a second channel (phone, in person). The other app shows the same number if the card really belongs to the person you know.",
      "Die Nummer stimmt überein":
        "The number matches",
      "Name (nur bei dir gespeichert)":
        "Name (stored only on your device)",
      "✍ Empfehlung unterschreiben":
        "✍ Sign a recommendation",
      "📇 Als eigenen Kontakt merken":
        "📇 Keep as own contact",
      "↩ Empfehlung widerrufen":
        "↩ Revoke the recommendation",
      "Erst die Sicherheitsnummer vergleichen und den Haken setzen.":
        "Compare the safety number first and tick the box.",
      "✓ Unterschrieben. Deine Karte trägt die Empfehlung im Raum mit; die andere App holt sie von selbst ab, wenn sie „👥 Wer ist im Raum?“ drückt. Klappt das nicht: diesen Text geben, sie fügt ihn unter „🤝 Empfehlungen“ ein.":
        "✓ Signed. Your card carries the recommendation in the room; the other app picks it up by itself when it presses “👥 Who is in the room?”. If that does not work: give them this text, they paste it under “🤝 Recommendations”.",
      "✓ Als eigenen Kontakt gemerkt. Empfehlungen dieser Kennung zählen jetzt bei dir.":
        "✓ Kept as own contact. Recommendations from this identifier now count for you.",
      "✓ Widerrufen. Der Widerruf reist mit deiner nächsten Anmeldung im Raum.":
        "✓ Revoked. The revocation travels with your next announcement in the room.",
      "🤝 Empfehlungen":
        "🤝 Recommendations",
      "Netzadmin dieses Netzes: ":
        "Network admin of this network: ",
      " (Sage-Protokol, offenes Mycel)":
        " (Sage-Protokol, open mycelium)",
      "keiner":
        "none",
      "Erhaltene Empfehlung einfügen":
        "Paste a received recommendation",
      "✓ Empfehlung übernehmen":
        "✓ Accept the recommendation",
      "Übernommen: ":
        "Accepted: ",
      " · ungültig: ":
        " · invalid: ",
      "✗ Der Text ist keine Empfehlung.":
        "✗ The text is not a recommendation.",
      "Eigene Kontakte":
        "Own contacts",
      "⛔ Sperrliste":
        "⛔ Block list",
      "⛔ Sperren":
        "⛔ Block",
      "Diese Kennung im ganzen Netz sperren (nur der Netzadmin)":
        "Block this identifier in the whole network (network admin only)",
      "Diese Kennung wirklich sperren? Sie verschwindet bei allen Apps dieses Netzes von der Karte, und ihre Fragen werden nicht mehr beantwortet. Lösen geht nur mit einer neuen Liste.":
        "Really block this identifier? It disappears from the map in every app of this network, and its questions are no longer answered. Lifting it is only possible with a new list.",
      "✓ Gesperrt. Die Liste reist mit deiner nächsten Anmeldung im Raum.":
        "✓ Blocked. The list travels with your next sign-in to the room.",
      "Keine gültige Sperrliste — niemand ist gesperrt.":
        "No valid block list — nobody is blocked.",
      "Sperrliste nicht prüfbar (Modul 02 fehlt) — niemand ist gesperrt.":
        "Block list cannot be checked (module 02 missing) — nobody is blocked.",
      "Gesperrt: ":
        "Blocked: ",
      " Kennung(en) · Stand ":
        " identifier(s) · as of ",
      "Erhaltene Sperrliste einfügen":
        "Paste a received block list",
      "✓ Sperrliste übernehmen":
        "✓ Accept the block list",
      "✓ Übernommen.":
        "✓ Accepted.",
      "Schon bekannt (nicht neuer).":
        "Already known (not newer).",
      "📋 Liste kopieren":
        "📋 Copy the list",
      "✓ Kopiert. Für die Ablage in Sage: sbkim/sperrliste.json.":
        "✓ Copied. To file in Sage: sbkim/sperrliste.json.",
      "Die Sperrliste unterschreibt nur der Netzadmin dieses Netzes. Gesperrte Kennungen erscheinen nicht auf der Karte, ihre Fragen werden nicht beantwortet und ihre Antworten verworfen. Die Liste ist öffentlich und reist auf den Karten im Raum mit; jede App prüft die Unterschrift selbst.":
        "Only the network admin of this network signs the block list. Blocked identifiers do not appear on the map, their questions are not answered and their answers are discarded. The list is public and travels on the cards in the room; every app checks the signature itself.",
      "Du bist der Netzadmin dieses Netzes: an jeder Karte steht „⛔ Sperren“.":
        "You are the network admin of this network: every card shows “⛔ Block”.",
      "Noch keine eigenen Kontakte.":
        "No own contacts yet.",
      "entfernen":
        "remove",
      "Empfehlen heißt: „Diese Kennung kenne ich.“ Eine Empfehlung zählt bei dir nur, wenn du dem Empfehlenden schon traust (Netzadmin oder eigener Kontakt), höchstens zwei Schritte weit und höchstens 180 Tage lang. Sie kommt von selbst an, wenn beide einmal im Raum sind. Ein Widerruf trägt immer einen Grund. Fällt eine empfohlene App auf, verfällt nur ihre Empfehlung. Bei einer Frage stehen empfohlene Karten vorn; die übrigen bleiben sichtbar und werden weiter gefragt.":
        "Recommending means: “I know this identifier.” A recommendation only counts for you if you already trust the one who recommends (network admin or own contact), at most two steps away and for at most 180 days. It arrives by itself once both are in the room. A revocation always carries a reason. If a recommended app is flagged, only its own recommendation lapses. When you ask, recommended cards come first; the others stay visible and are still asked.",
      "Grund des Widerrufs (Pflicht, wird mit unterschrieben)":
        "Reason for the revocation (required, signed along)",
      "Ein Widerruf braucht einen Grund.":
        "A revocation needs a reason.",
      "⏳ Empfehlung von ":
        "⏳ Recommendation from ",
      " läuft am ":
        " expires on ",
      " ab. Verlängerung beim Empfehlenden anfragen; nur er kann neu unterschreiben.":
        ". Ask the one who recommended you to renew it; only they can sign again.",
      " · ⏳ läuft bald ab":
        " · ⏳ expires soon",
      "Nur Empfohlenen antworten":
        "Answer only recommended nodes",
      "An: eine Frage wird nur beantwortet, wenn ihr Absender bei dir Netzadmin, eigener Kontakt oder empfohlen ist. Unsignierte Fragen bleiben dann ohne Antwort. Karten und Fragen im Raum sieht jeder weiter.":
        "On: a question is only answered if its sender is the network admin, an own contact or recommended for you. Unsigned questions then get no answer. Everyone still sees the cards and questions in the room.",
      "Diese Version von Modul 23 kann keine Sicherheitsnummer rechnen.":
        "This version of module 23 cannot compute a safety number.",
      "Netzadmin (Kennung, optional)":
        "Network admin (identifier, optional)",
      "🤝 eigener Kontakt":
        "🤝 own contact",
      "Empfehlung geprüft (S5) — gatet nichts, nicht empfohlene Knoten bleiben sichtbar":
        "Recommendation checked (S5) — blocks nothing, nodes without a recommendation stay visible",
      "\n\n🧠 KI-Richter: nicht gefragt — die Antwort ist nicht unterschrieben.":
        "\n\n🧠 AI judge: not asked — the answer is not signed.",
      "KI-Anbieter wählen":
        "Choose an AI provider",
      "Kein gemerkter Schlüssel oder falsches Passwort. ":
        "No remembered key, or the wrong password. ",
      "Keine Antwort — Knoten offline/nicht wach (Visitenkarte veraltet).":
        "No answer — node offline or not awake (calling card out of date).",
      "Keine Antwort — der Knoten ist gerade nicht offen/wach.":
        "No answer — the node is not open/awake right now.",
      "Keine Antwort.":
        "No answer.",
      "Keiner der ":
        "None of the ",
      "Kennung aus einer Sicherungs-Datei zurückholen":
        "Fetch an identifier back from a backup file",
      "Kennung in eine verschlüsselte Datei sichern":
        "Back the identifier up into an encrypted file",
      "Eine Kennung, eine Spore: im Siegel signierst du dieselbe. Einmal genügt.":
        "One identity, one spore: in the seal you sign that very same one. Once is enough.",
      "\nDas ist dieselbe Sicherung wie im Siegel — eine Datei genügt.":
        "\nThis is the same backup as the one in the seal — one file is enough.",
      "Letzte Sicherung: ":
        "Last backup: ",
      "MODUL 23 UI RENDEZVOUS-KNOPF bereit (öffentlich, app-agnostisch), Funktionen: init/show/hide/isOpen":
        "MODULE 23 UI RENDEZVOUS BUTTON ready (public, app-agnostic), functions: init/show/hide/isOpen",
      "Meine Kennung: ":
        "My identifier: ",
      "Merkhilfe fürs Passwort (freiwillig, leer lassen möglich) — NICHT das Passwort selbst:":
        "A reminder for the password (voluntary, may be left empty) — NOT the password itself:",
      "Mit dem Knotennetz verbinden":
        "Connect to the node network",
      "Modul 02 (Identitäts-Fächer) ist in dieser App nicht geladen.":
        "Module 02 (identity drawers) is not loaded in this app.",
      "Modul 02 (Sicherung) ist in dieser App nicht geladen — Einspielen nicht möglich.":
        "Module 02 (backup) is not loaded in this app — playing a backup in is not possible.",
      "Modul 02 (Sicherung) ist in dieser App nicht geladen — Sicherung nicht möglich.":
        "Module 02 (backup) is not loaded in this app — backing up is not possible.",
      "Modul 02 (Sicherung) ist in dieser App nicht geladen.":
        "Module 02 (backup) is not loaded in this app.",
      "Modul 23 (SbkimRendezvous) nicht geladen.":
        "Module 23 (SbkimRendezvous) not loaded.",
      "Modul 23 mit Bau 23.B (askNode) nicht geladen.":
        "Module 23 with build 23.B (askNode) not loaded.",
      "Modul 23 mit Bau 23.B (enableAnswering) nicht geladen.":
        "Module 23 with build 23.B (enableAnswering) not loaded.",
      "Nichts aufzuräumen — es gibt nur ein Fach.":
        "Nothing to tidy up — there is only one drawer.",
      "Nichts aufzuräumen — nur das aktive Fach ist belegt.":
        "Nothing to tidy up — only the active drawer is in use.",
      "Niemand (Fremdes) im Raum. Lass den Gegenknoten zuerst „🌐 Mit dem Knotennetz verbinden“ drücken — dann hier nochmal „👥 Wer ist im Raum?“.":
        "Nobody (from outside) in the room. Let the other node press “🌐 Connect to the node network” first — then press “👥 Who is in the room?” here again.",
      "Noch keine Kennung in diesem Browser — „🌐 Mit dem Knotennetz verbinden“ fragt dich vorher.":
        "No identifier in this browser yet — “🌐 Connect to the node network” asks you first.",
      "Noch nichts zu sichern: der Schlüssel liegt hier, aber die Visitenkarte (Spore) fehlt.\n":
        "Nothing to back up yet: the key is here, but the calling card (spore) is missing.\n",
      "Nur verwandte Knoten zeigen":
        "Show related nodes only",
      "Passwort der Datei":
        "Password of the file",
      "Passwort fehlt (mindestens 8 Zeichen).":
        "Password missing (at least 8 characters).",
      "Passwort für die Sicherungs-Datei (mindestens 8 Zeichen). Ohne dieses Passwort ist die Datei wertlos — es wird nirgends gespeichert, auch nicht hier.":
        "Password for the backup file (at least 8 characters). Without this password the file is worthless — it is stored nowhere, not even here.",
      "Passwort vergessen? Kein Drama — hol dir beim Anbieter gratis einen neuen Schlüssel und leg ihn neu ab.":
        "Forgotten the password? No drama — get a fresh key from the provider for free and store it again.",
      "Passwort wiederholen":
        "Repeat password",
      "Passwort zu kurz — mindestens 8 Zeichen.":
        "Password too short — at least 8 characters.",
      "Schlüssel beim Anbieter holen":
        "Get a key from the provider",
      "Schlüssel sicher merken":
        "Remember the key safely",
      "Sicherungs-Datei wählen und ihr Passwort eingeben. Danach ist die Kennung aus der Datei wieder die deine.":
        "Choose a backup file and enter its password. Afterwards the identifier from the file is yours again.",
      "Siegel öffnen":
        "Open the seal",
      "Solange sie fehlt, lässt sich nichts sichern. Einmal „🌐 Mit dem Knotennetz verbinden“ ":
        "While it is missing, nothing can be backed up. One press of “🌐 Connect to the node network” ",
      "Speicher dauerhaft: ":
        "Storage permanent: ",
      "Tresor (Modul 20) nicht geladen.":
        "Vault (module 20) not loaded.",
      "Tresor-Passwort (min. 8 Zeichen) — verschlüsselt deinen KI-Schlüssel:":
        "Vault password (min. 8 characters) — encrypts your AI key:",
      "Tresor-Passwort — holt deinen gemerkten KI-Schlüssel:":
        "Vault password — fetches your remembered AI key:",
      "Triff andere SBKIM-Knoten im gemeinsamen Raum — server-los, direkt aus deinem Browser. Du kannst dieses Fenster schließen und normal weiterarbeiten; nur die App-Seite selbst offen lassen, damit du erreichbar bleibst.":
        "Meet other SBKIM nodes in the shared room — server-less, straight from your browser. You may close this window and carry on working normally; just leave the app page itself open so you stay reachable.",
      "Wie gut der Knoten zur Frage passt":
        "How well the node fits the question",
      "Wie verwandt die Domäne ist":
        "How related the domain is",
      "Ziehen zum Verschieben":
        "Drag to move",
      "Zur Pille minimieren":
        "Minimise to the pill",
      "Zurück an den festen Platz in der Leiste":
        "Back to the fixed place in the bar",
      "\n  (keine Treffer in seinem Buch — ehrlich leer)":
        "\n  (no hits in its own book — honestly empty)",
      "\n(Bei Netz-/Modell-Fehler: Verbindung prüfen und nochmal.)":
        "\n(On a network or model error: check the connection and try again.)",
      "\n(Du bist im Raum und erreichbar. „👥 Wer ist im Raum?“ zeigt sie, sobald ihre Karte frisch ist.)":
        "\n(You are in the room and reachable. “👥 Who is in the room?” shows them as soon as their card is fresh.)",
      "\n(Häufigster Grund: falsches Passwort oder eine Datei, die keine SBKIM-Sicherung ist.)":
        "\n(Most common reason: the wrong password, or a file that is not an SBKIM backup.)",
      "\n(Raum-Neulesen fehlgeschlagen.)":
        "\n(Re-reading the room failed.)",
      "\nBewahre die Datei getrennt vom Gerät auf. Mit ihr und dem Passwort ist eine verlorene Kennung wiederherstellbar.":
        "\nKeep the file separate from the device. With it and the password, a lost identifier can be restored.",
      "\nDas ist nicht umkehrbar. Wenn du unsicher bist: erst „💾 Sicherung anlegen“.":
        "\nThis cannot be undone. If you are unsure: “💾 Make a backup” first.",
      "\nDie Frage bleibt in deinem Briefkasten offen — ich hole die Antwort automatisch beim nächsten Öffnen (oder tippe 📬 Antworten abholen).":
        "\nThe question stays open in your mailbox — I fetch the answer automatically next time you open this (or tap 📬 Fetch answers).",
      "\nOder hol dir die Antwort selbst: „↗ App öffnen“ in der Karte oben öffnet ":
        "\nOr fetch the answer yourself: “↗ Open app” on the card above opens ",
      "\nSprach-Modell lädt  ":
        "\nLanguage model loading  ",
      "\n\n🧠 KI-Richter: kein Urteil":
        "\n\n🧠 AI judge: no verdict",
      "\n⚠ Nicht entfernt: ":
        "\n⚠ Not removed: ",
      "dein KI-Schlüssel — bleibt nur im Browser":
        "your AI key — stays in the browser only",
      "den Knoten":
        "the node",
      "noch keine (erst verbinden)":
        "none yet (connect first)",
      "vervollständigt sie — oder im Siegel Schritt 2 „Spore erzeugen“.":
        "completes it — or step 2 in the seal, “Create spore”.",
      "— Bedeutungs-Suche: sein Knoten hat in SEINEM Buch nach deinem Sinn gesucht.":
        "— Search by meaning: its node searched ITS own book for your sense.",
      "— Beurteilt nach Bedeutung (✓ = passt). Frage und Titel gingen verdeckt an den KI-Anbieter; dein Schlüssel blieb im Browser.":
        "— Judged by meaning (✓ = fits). The question and the titles went to the AI provider in masked form; your key stayed in the browser.",
      "„Spore erzeugen“. Danach lässt sie sich sichern.":
        "“Create spore”. After that it can be backed up.",
      "• Alt-Topf „sbkim“ gelöscht: ":
        "• Old pot “sbkim” deleted: ",
      "• Lokal abgelehnt — Bedeutungs-Ähnlichkeit ":
        "• Rejected locally — meaning similarity ",
      "… keine Antwort — Karte evtl. veraltet. Ich lese den Raum neu und frage die frischeste Karte …":
        "… no answer — the card may be out of date. I am re-reading the room and asking the freshest card …",
      "…":
        "…",
      "→ Der Browser darf diesen Speicher später aufräumen — dann wäre deine Kennung weg. Am sichersten: die App auf den Startbildschirm legen (installieren). Eine Sicherung deiner Identität schützt zusätzlich.":
        "→ The browser may tidy this storage away later — your identifier would then be gone. Safest: put the app on the home screen (install it). A backup of your identity protects you on top of that.",
      "→ Hefte deine Visitenkarte in den gemeinsamen Raum …":
        "→ Pinning your calling card in the shared room …",
      "→ Hefte deine Visitenkarte in den gemeinsamen Raum …\n":
        "→ Pinning your calling card in the shared room …\n",
      "→ Lese die Fächer …":
        "→ Reading the drawers …",
      "→ Spiele die Sicherung ein …":
        "→ Playing the backup in …",
      "→ Verbinde mit dem Netz …":
        "→ Connecting to the network …",
      "→ Verbinde mit dem Netz …\n":
        "→ Connecting to the network …\n",
      "→ Verschlüssele die Sicherung … (das dauert bewusst einen Moment)":
        "→ Encrypting the backup … (this deliberately takes a moment)",
      "↗ App öffnen":
        "↗ Open app",
      "⚠ Angefangene Kennung: der Schlüssel liegt hier, die Visitenkarte (Spore) fehlt noch.\n":
        "⚠ Identifier only started: the key is here, the calling card (spore) is still missing.\n",
      "⚠ Für diesen Knoten liegt hier noch KEINE Sicherung. Ohne sie ist ein Verlust nicht reparierbar.":
        "⚠ There is NO backup here for this node yet. Without one, a loss cannot be repaired.",
      "✓ ANDOCK ETABLIERT mit ":
        "✓ DOCKING ESTABLISHED with ",
      "✓ Antwort von ":
        "✓ Answer from ",
      "✓ Du bist im Raum (nodeId ":
        "✓ You are in the room (nodeId ",
      "✓ Du bist im Raum — deine Visitenkarte hängt, du lauschst.\n":
        "✓ You are in the room — your calling card is pinned, you are listening.\n",
      "✓ Frische Identität: ":
        "✓ Fresh identity: ",
      "✓ Identität erzeugt: ":
        "✓ Identity created: ",
      "✓ Neu im Raum angemeldet.\n":
        "✓ Signed in to the room again.\n",
      "  ✗ Relais lehnt ab: ":
        "  ✗ Relay rejects: ",
      "ohne Grund":
        "no reason given",
      "⚠ Angemeldet, Bestätigung fehlt — kein Relais hat binnen der Frist geantwortet. Ob deine Visitenkarte hängt, ist nicht belegt.\n":
        "⚠ Signed in, confirmation missing — no relay answered within the time limit. Whether your calling card is pinned is not confirmed.\n",
      "✓ Sicherung eingespielt — die Kennung aus der Datei ist wieder aktiv.\nOben unter „Meine Kennung“ steht sie jetzt. Danach einmal „🌐 Mit dem Knotennetz verbinden“, damit die Visitenkarte wieder im Raum hängt.":
        "✓ Backup played in — the identifier from the file is active again.\nIt now stands under “My identifier” above. After that, press “🌐 Connect to the node network” once so the calling card hangs in the room again.",
      "✓ Sicherung erzeugt, aber der Download ging in diesem Browser nicht. Bitte nochmal versuchen.":
        "✓ Backup created, but the download did not work in this browser. Please try again.",
      "✓ Sicherung erzeugt: ":
        "✓ Backup created: ",
      "✗ Aufräumen fehlgeschlagen: ":
        "✗ Tidying up failed: ",
      "✗ Fächer lesen fehlgeschlagen: ":
        "✗ Reading the drawers failed: ",
      "✗ Raum-Lesen fehlgeschlagen: ":
        "✗ Reading the room failed: ",
      "✗ Sicherung fehlgeschlagen: ":
        "✗ Backup failed: ",
      "❓ Frage <":
        "❓ Question <",
      "❓ Zuerst oben eine Frage eintippen (z.B. kuchen), dann ❓ Fragen antippen.":
        "❓ First type a question above (e.g. cake), then tap ❓ Ask.",
      "🆕 Neue Kennung anlegen":
        "🆕 Create a new identifier",
      "🌐 Mit dem Knotennetz verbinden":
        "🌐 Connect to the node network",
      "🎤 Sprach-Engine braucht einen EU-Schlüssel — bitte tippen.":
        "🎤 The speech engine needs an EU key — please type instead.",
      "🎤 Sprache, in der du sprichst":
        "🎤 The language you speak",
      "🎤 Spracheingabe (Modul 21) nicht geladen — bitte tippen.":
        "🎤 Speech input (module 21) not loaded — please type instead.",
      "🎤 Sprich jetzt deine Frage in ":
        "🎤 Speak your question now in ",
      "🎤 nicht möglich — bitte tippen.":
        "🎤 not possible — please type instead.",
      "🏅 Werkstatt im Siegel öffnen":
        "🏅 Open the workshop in the seal",
      "👥 Lese den gemeinsamen Raum …":
        "👥 Reading the shared room …",
      "👥 Lese den gemeinsamen Raum …\n":
        "👥 Reading the shared room …\n",
      "👥 Wer ist im Raum?":
        "👥 Who is in the room?",
      "💬 Antworten AN — dein Knoten beantwortet jetzt Fragen anderer Knoten mit den Top-Treffern seiner Bedeutungs-Suche (nur Titel). App-Seite offen lassen (Fenster darf zu).":
        "💬 Answering ON — your node now answers other nodes' questions with the top hits of its meaning search (titles only). Leave the app page open (the window may close).",
      "💬 Antworten: an":
        "💬 Answering: on",
      "💾 Datei erzeugen":
        "💾 Create the file",
      "💾 Sicherung anlegen":
        "💾 Make a backup",
      "📥 Sicherung einspielen":
        "📥 Play a backup in",
      "📬 Dein Briefkasten (":
        "📬 Your mailbox (",
      "📬 Dein Briefkasten:":
        "📬 Your mailbox:",
      "📬 Keine offenen Fragen. Stelle über „🔎 Antwort holen“ eine Frage an einen Knoten — bleibt er stumm (z.B. gerade zu), bleibt die Frage hier offen und ich hole die Antwort automatisch beim nächsten Öffnen.":
        "📬 No open questions. Ask a node something via “🔎 Fetch answer” — if it stays silent (closed right now, say), the question stays open here and I fetch the answer automatically next time you open this.",
      "🔎 Antwort holen":
        "🔎 Fetch answer",
      "🔎 Diese Frage lief gerade — kurz warten, dann erneut.":
        "🔎 That question was just running — wait a moment, then try again.",
      "🔎 Frage-Passung ":
        "🔎 Question fit ",
      "🔎 Kein wirklich gut passender Knoten im Raum — ich frage trotzdem den nächstliegenden (":
        "🔎 No really well-matching node in the room — I am asking the nearest one anyway (",
      "🔎 Suche den passenden Knoten …":
        "🔎 Looking for the matching node …",
      "🔎 Suche im Raum den Knoten, der am besten zu deiner Frage passt …":
        "🔎 Looking for the node in the room that best fits your question …",
      "🔎 Suche läuft schon — einen Moment …":
        "🔎 A search is already running — one moment …",
      "🔎 Zuerst oben eine Frage eintippen, dann „🔎 Antwort holen“.":
        "🔎 First type a question above, then “🔎 Fetch answer”.",
      "🔑 Schlüssel holen ↗":
        "🔑 Get a key ↗",
      "🔒 Schlüssel verschlüsselt im Tresor gemerkt — beim nächsten Mal mit 🔓 entsperren. ":
        "🔒 Key remembered encrypted in the vault — unlock it with 🔓 next time. ",
      "🔓 Schlüssel aus dem Tresor geholt.":
        "🔓 Key fetched from the vault.",
      "🗂 Mehrfach-Kennungen aufräumen":
        "🗂 Tidy up multiple identifiers",
      "🤝 Ein Knoten hat sich gerade mit dir verbunden:":
        "🤝 A node has just connected to you:",
      "🤝 Handshake an ":
        "🤝 Handshake to ",
      "🧹 Alt-Speicher aufräumen & neu anmelden":
        "🧹 Tidy up old storage & sign in again",
      "🧹 Aufgeräumt & neu angemeldet:\n":
        "🧹 Tidied up & signed in again:\n",
      "🧹 Ja, alte Fächer entfernen":
        "🧹 Yes, remove the old drawers",
      "🧹 Räume auf & melde neu an …":
        "🧹 Tidying up & signing in again …",
      "🧹 Räume den geteilten Alt-Speicher dieser Adresse auf …\n":
        "🧹 Tidying up this address's shared old storage …\n",
      "🪪 Bitte einmal entscheiden — siehe „Kennung sichern“ oben.":
        "🪪 Please decide once — see “Secure the identifier” above.",
      "🪪 Kennung sichern":
        "🪪 Secure the identifier",

      // ── Nachgetragen 2026-09-14: Texte, die NICHT durch T() gingen.
      // Gefunden nicht vom Woerterbuch-Waechter (der misst Woerterbuch↔T()),
      // sondern von einem zweiten, der jede ANZEIGE-Stelle prueft.
      "📬 Antworten abholen":
        "📬 Fetch replies",
      "🔁 Stelle ":
        "🔁 Asking ",
      "Eintrag entfernen":
        "Remove entry",
      "ja":
        "yes",
      "nein":
        "no",
      "unbekannt":
        "unknown",
      "Abbrechen":
        "Cancel",
      "📥 Ja, ersetzen":
        "📥 Yes, replace",
      "📥 Einspielen":
        "📥 Play in",
      "\nSprach-Modell geladen ✓":
        "\nLanguage model loaded ✓",
      "Tipps ausschalten":
        "Turn tips off",
      "Tipps einschalten":
        "Turn tips on",
      "🙋 Nur neu anmelden":
        "🙋 Just re-announce",
      "Antworten abholen":
        "Fetch replies",
      "🔁 offene nochmal fragen":
        "🔁 ask the open ones again",
      "Offene Fragen neu stellen":
        "Ask the open questions again",
      "🗑 leeren":
        "🗑 empty",
      "Briefkasten leeren":
        "Empty the mailbox",
      "🧬 nur verwandte: aus":
        "🧬 related only: off",
      "💬 Antworten: aus":
        "💬 Replies: off",
      "🧠 KI-Richter: aus":
        "🧠 AI judge: off",
      "🔒 im Tresor merken":
        "🔒 keep in the vault",
      "🔓 Tresor entsperren":
        "🔓 Unlock the vault",
      "🧬 nur verwandte: ":
        "🧬 related only: ",
      "an":
        "on",
      "aus":
        "off",
      "✗ Verbinden fehlgeschlagen: ":
        "✗ Connecting failed: ",
      "✗ Anmelden fehlgeschlagen: ":
        "✗ Announcing failed: ",
      "(unbekannt)":
        "(unknown)",
      "Knoten":
        "node",
      "angemeldet ":
        "announced ",
      "🤝 Andocken":
        "🤝 Connect",
      "❓ gezielt fragen":
        "❓ ask directly",
      "🧠 KI-Richter: ":
        "🧠 AI judge: ",
      "\n\n🧠 KI-Richter beurteilt nach Bedeutung …":
        "\n\n🧠 The AI judge is ranking by meaning …",
      " — rohe Reihenfolge bleibt.":
        " — the raw order stays.",
      "\n\n🧠 KI-Richter-Fehler: ":
        "\n\n🧠 AI judge error: ",
      "> an ":
        "> to ",
      "✗ Fehler: ":
        "✗ Error: ",
      "💬 Antworten ausgeschaltet.":
        "💬 Replies turned off.",
      " (lebende ID, max ~12 s) …":
        " (live ID, max ~12 s) …",
      "\n✗ Fehler: ":
        "\n✗ Error: ",
      "🔒 Eigenes Netz: ":
        "🔒 Own network: ",
      "🔒 Eigenes Netz":
        "🔒 Own network",
      "⚠ Netz-Einstellung ungültig — es wird nicht verbunden: ":
        "⚠ Network setting invalid — not connecting: ",
      "… Netz-Code wird gelesen":
        "… reading network code",
      "Eigener Raum ohne Code (nicht verschlüsselt)":
        "Own room without a code (not encrypted)",
      "🌐 Öffentliches Netz (Vorgabe)":
        "🌐 Public network (default)",
      "Diese Version von Modul 23 kennt kein eigenes Netz.":
        "This version of module 23 has no own network.",
      "✓ Übernommen. Diese App verbindet sich jetzt und bei jedem Öffnen mit diesem Netz.":
        "✓ Applied. This app now connects to this network, and does so every time it opens.",
      "Zurück im öffentlichen Netz. Verbunden wird erst auf deinen Knopfdruck.":
        "Back in the public network. It connects only when you press the button.",
      "✓ Link kopiert. ":
        "✓ Link copied. ",
      "Link unten markieren und kopieren. ":
        "Select and copy the link below. ",
      "Wer den Link hat, ist im Netz — nur an eigene Geräte weitergeben.":
        "Whoever has the link is in the network — only pass it to your own devices.",
      "Diesem Netz beitreten?":
        "Join this network?",
      "Beitreten":
        "Join",
      "Nicht beitreten":
        "Do not join",
      "Nicht beigetreten. Es bleibt bei der bisherigen Einstellung.":
        "Not joined. The previous setting stays.",
      "🔒 Netz":
        "🔒 Network",
      "Name":
        "Network name",
      "Relais (wss://…)":
        "Relay (wss://…)",
      "Netz-Code":
        "Network code",
      "🎲 Code erzeugen":
        "🎲 Create code",
      "✓ Übernehmen":
        "✓ Apply",
      "🔗 Link kopieren":
        "🔗 Copy link",
      "🌐 Zurück ins öffentliche Netz":
        "🌐 Back to the public network",
      "Neuer Code erzeugt — erst mit „Übernehmen“ gilt er.":
        "New code created — it applies only after “Apply”.",
      "Im eigenen Netz sehen sich nur Apps mit demselben Code; Karten, Fragen und Antworten sind verschlüsselt. Ein neues Tool tritt bei, indem es den Link öffnet. Der Code bleibt auf dem Gerät und geht nie an einen Server.":
        "In an own network only apps with the same code see each other; cards, questions and answers are encrypted. A new tool joins by opening the link. The code stays on the device and never goes to a server.",
  } };

  function sprache() {
    if (cfg.lang === "de" || cfg.lang === "en") return cfg.lang;
    try {
      var d = doc();
      var l = String((d && d.documentElement && d.documentElement.lang) || "").slice(0, 2).toLowerCase();
      if (l === "en") return "en";
    } catch (_e) {}
    return "de";
  }

  /* Bei JEDEM Aufruf neu nachsehen, nicht einmal beim Laden merken: wer die
   * Sprache umschaltet und danach das Fenster oeffnet, bekaeme sonst die alte. */
  function T(de) {
    if (sprache() !== "en") return de;
    var w = TEXTE.en;
    return (w && Object.prototype.hasOwnProperty.call(w, de)) ? w[de] : de;
  }
  var mounted = false;
  var btnEl = null, panelEl = null, outEl = null, cardsEl = null, relOnlyBtn = null, incomingEl = null;
  // Stufe 0a (Identität haltbar machen) — zwei ehrliche Status-Zeilen im Panel.
  var idValEl = null, persistValEl = null, persistHintEl = null;

  // Empfänger-Hinweis (Klaus 2026-07-11): wenn ein FREMDER Knoten sich mit
  // diesem hier verbindet, beantwortet Modul 05 den Handshake live und meldet
  // sbkim:handshake mit direction:"incoming". Ohne diesen Hinweis geschieht das
  // Andocken beim Antworter unsichtbar (Klaus' Befund: „Handshake gemacht, aber
  // die Gegenseite hat's nicht registriert"). REINE Anzeige — ändert nichts am
  // Protokoll oder am 0.80-Andock-Riegel. Fail-soft.
  var _hsHandler = null;
  var _incoming = [];   // [{id}] neueste zuerst, dedupe nach nodeId, Cap 5
  function _shortNodeId(id) {
    return (typeof id === "string" && id.length > 10) ? id.slice(0, 9) + "…" : (id || "?");
  }
  function renderIncoming() {
    if (!incomingEl) return;
    if (!_incoming.length) { incomingEl.style.display = "none"; incomingEl.textContent = ""; return; }
    var title = _incoming.length === 1
      ? T("🤝 Ein Knoten hat sich gerade mit dir verbunden:")
      : "🤝 " + _incoming.length + T(" Knoten haben sich mit dir verbunden:");
    var lines = _incoming.map(function (e) { return "  • " + _shortNodeId(e.id); }).join("\n");
    incomingEl.textContent = title + "\n" + lines +
      T("\n(Du bist im Raum und erreichbar. „👥 Wer ist im Raum?“ zeigt sie, sobald ihre Karte frisch ist.)");
    incomingEl.style.display = "block";
  }
  function startIncomingWatch() {
    if (_hsHandler) return;
    _hsHandler = function (ev) {
      var dd = ev && ev.detail; if (!dd) return;
      if (dd.direction !== "incoming" || dd.outcome !== "established") return;
      var id = (typeof dd.peerNodeId === "string" && dd.peerNodeId) ? dd.peerNodeId : "?";
      _incoming = _incoming.filter(function (e) { return e.id !== id; });
      _incoming.unshift({ id: id });
      if (_incoming.length > 5) _incoming.length = 5;
      renderIncoming();
      // Auch minimiert wahrnehmbar: Blasen-Titel als Hinweis.
      try { if (btnEl) btnEl.title = T("Ein Knoten hat sich verbunden — öffnen"); } catch (_e) {}
    };
    try { global.addEventListener("sbkim:handshake", _hsHandler); } catch (_e) {}
  }

  // Stufe 0b Nachtrag (Klaus' Frage 2026-07-30: „übernimmt das Netz-Panel die im
  // Siegel erzeugte Kennung automatisch?"). Antwort: ja — beide greifen in
  // DIESELBE Schublade, es gibt pro App nur EINE Identität, nichts wird kopiert.
  // Was fehlte, war die ANZEIGE: entstand die Kennung woanders (Siegel-Wizard,
  // Andock-Werkzeug) während das Panel offen stand, blieb hier der alte Stand
  // stehen. Modul 02 feuert beim ersten getOrCreateIdentity `sbkim:alive` —
  // darauf hören wir und frischen die zwei Statuszeilen + den Sicherungs-Hinweis
  // auf. REINE Anzeige, fail-soft, kein Netz-Verkehr, keine eigene Anlage.
  var _aliveHandler = null;
  function startIdentityWatch() {
    if (_aliveHandler) return;
    _aliveHandler = function () {
      try { refreshStatus(); } catch (_e) { /* fail-soft */ }
      try { refreshIdentityBox(); } catch (_e) { /* fail-soft */ }
    };
    try { global.addEventListener("sbkim:alive", _aliveHandler); } catch (_e) {}
  }

  // ── A12 Phase 2: Briefkasten-UI (offene Fragen + Antworten nachlesen) ──
  // LEHRE aus dem git-Briefkasten (Klaus 2026-07-11): ein Briefkasten scheitert
  // am LESEN, nicht am Schreiben — weil das Lesen freiwillig/unsichtbar ist.
  // Darum hier: (1) offene Fragen werden gemerkt, (2) beim Öffnen wird AUTOMATISCH
  // nachgelesen (kein Knopf-Erinnern), (3) ein sichtbarer 📬-Zähler an der Blase
  // meldet ungelesene Post von selbst. Speicher app-eigen (dbSuffix-Suffix →
  // keine Kollision auf geteilter github.io-Adresse). Nur eigene Fragen/Antworten,
  // kein Fremd-PII. Grenze: Relais-Aufbewahrung (Modul 23 fetchAnswers).
  var RDV_BUBBLE_BASE = "🌐 Mycel";   // kurze Pille (Klaus 2026-07-24, Eigenname = unverwechselbar); voller Text in Kopfzeile + Tooltip
  var mailBtn = null, reAskBtn = null, clearMailBtn = null;
  // Lebenszyklus-Regelung (Klaus 2026-07-11) — gegen Überladung, per Browser:
  //  · RDV_MAILBOX_MAX  : Obergrenze der lokalen Liste (einstellbar via init).
  //  · OPEN_TTL_MS      : nach dieser Zeit gilt eine unbeantwortete Frage als
  //    „abgelaufen" (die Relais-Frage ist dann weg — realistisch am Lookback-
  //    Fenster orientiert, mit Reserve). Abgelaufene nerven nicht (kein Zähler),
  //    lassen sich aber per „🔁 nochmal fragen" neu stellen.
  //  · Beantwortete + gesehene werden automatisch entfernt (erledigt → weg).
  // WICHTIG: die RELAIS-Aufbewahrung regelt das Relais selbst — der Client kann
  // Relais-Ereignisse nicht zuverlässig löschen. Hier wird nur der LOKALE
  // Briefkasten gepflegt.
  var RDV_MAILBOX_MAX = 20;
  var RDV_MAILBOX_OPEN_TTL_MS = 45 * 60 * 1000; // 45 min (> 30-min-Lookback + Reserve)
  function pendingKey() { return "sbkim_rdv_pending_" + (cfg.dbSuffix || "default"); }
  function loadPending() {
    try { var s = global.localStorage.getItem(pendingKey()); var a = s ? JSON.parse(s) : []; return Array.isArray(a) ? a : []; }
    catch (_e) { return []; }
  }
  function savePending(list) {
    try { global.localStorage.setItem(pendingKey(), JSON.stringify((list || []).slice(0, RDV_MAILBOX_MAX))); } catch (_e) {}
  }
  // Lokale Müllabfuhr: beantwortet+gesehen raus; offene > TTL → abgelaufen.
  function pruneMail() {
    var now = Date.now();
    var list = loadPending().map(function (e) {
      if (e.status === "offen" && typeof e.ts === "number" && (now - e.ts) > RDV_MAILBOX_OPEN_TTL_MS) {
        var c = {}; for (var k in e) { if (Object.prototype.hasOwnProperty.call(e, k)) c[k] = e[k]; }
        c.status = "abgelaufen"; return c;
      }
      return e;
    }).filter(function (e) { return !(e.status === "beantwortet" && e.seen === true); });
    savePending(list);
    return list;
  }
  // Entdoppeln (Klaus 2026-07-12, Screenshot: dieselbe Frage x-fach im Kasten):
  // Der Briefkasten-Eintrag wird nach (Frage-Text, Ziel-Name) zusammengefasst —
  // nicht nach der jedes Mal neuen qid. Normalisiert (trim + lowercase). So wird
  // aus 13 identischen „offen: Erfrischungsgetränk … an Mixarium“ EIN Eintrag mit
  // Zähler. Reiner Anzeige-/Speicher-Fix — kein Protokoll, kein PII.
  function normQ(s) { return String(s == null ? "" : s).trim().toLowerCase(); }
  function dedupeKey(text, toName) { return normQ(text) + "→" + normQ(toName); }
  function recordOpenQuestion(res, card, text) {
    // Nur wenn die Frage wirklich offen blieb (Timeout mit qid). Byte-gleich
    // no-op, wenn Modul 23 noch kein pending/qid liefert (ältere Fassung).
    if (!res || res.ok || !res.qid) return;
    var toName = (card && card.nodeName) || "Knoten";
    var toNodeId = (card && card.nodeId) || null;
    // Partner-Link je Eintrag (Klaus 2026-07-12): Adresse beim Schreiben mit
    // ablegen, damit der Briefkasten später „↗ App öffnen“ zeigen kann.
    var endpoint = (card && card.spore && typeof card.spore.endpoint === "string") ? card.spore.endpoint : null;
    var key = dedupeKey(text, toName);
    var list = loadPending();
    var idx = -1;
    for (var i = 0; i < list.length; i++) {
      if (list[i].status !== "beantwortet" && dedupeKey(list[i].text, list[i].toName) === key) { idx = i; break; }
    }
    var now = Date.now();
    if (idx >= 0) {
      // Bestehende offene Gruppe aktualisieren: neueste qid gilt, Zähler +1,
      // lastTs frisch, wieder ganz nach oben. Endpoint nur ergänzen, nie leeren.
      var e = list[idx];
      e.qid = res.qid;
      e.toNodeId = toNodeId || e.toNodeId;
      e.endpoint = endpoint || e.endpoint || null;
      e.tries = (typeof e.tries === "number" ? e.tries : 1) + 1;
      e.ts = now;
      e.status = "offen"; e.seen = true;
      list.splice(idx, 1); list.unshift(e);
    } else {
      list.unshift({ qid: res.qid, toNodeId: toNodeId, toName: toName, endpoint: endpoint,
                     text: String(text || ""), ts: now, tries: 1, status: "offen", seen: true });
    }
    savePending(list);
    updateMailBadge();
  }
  function mailUnreadCount() {
    // abgelaufene zählen NICHT (kein Nörgeln); offen + neu-beantwortet schon.
    return loadPending().filter(function (e) { return e.status === "offen" || (e.status === "beantwortet" && !e.seen); }).length;
  }
  function updateMailBadge() {
    var n = mailUnreadCount();
    if (btnEl) btnEl.textContent = RDV_BUBBLE_BASE + (n ? "  📬" + n : "");
    if (mailBtn) mailBtn.textContent = T("📬 Antworten abholen") + (n ? " (" + n + ")" : "");
  }
  // Nachlesen über Modul 23 fetchAnswers (Lookback). silent → nur Badge updaten;
  // sonst zusätzlich die Briefkasten-Ansicht zeigen. Fail-soft.
  function recheckMail(opts) {
    opts = opts || {};
    pruneMail();
    var r = rdv();
    if (!r || typeof r.fetchAnswers !== "function") { updateMailBadge(); if (opts.show) renderMail(); return; }
    var open = loadPending().filter(function (e) { return e.status === "offen"; });
    if (!open.length) { updateMailBadge(); if (opts.show) renderMail(); return; }
    // Bau 23.R: je Frage den GEFRAGTEN Knoten mitgeben — nur dessen Antwort zählt.
    r.fetchAnswers(open.map(function (e) { return e.toNodeId ? { qid: e.qid, toNodeId: e.toNodeId } : e.qid; })).then(function (res) {
      if (res && res.ok && Array.isArray(res.answers) && res.answers.length) {
        var byQid = {}; res.answers.forEach(function (a) { if (a && a.qid) byQid[a.qid] = a; });
        var cur = loadPending().map(function (e) {
          if (e.status === "offen" && byQid[e.qid]) {
            var a = byQid[e.qid];
            return { qid: e.qid, toNodeId: e.toNodeId || null, toName: e.toName, text: e.text, ts: e.ts, status: "beantwortet", seen: false,
                     answer: { fromName: e.toName, bestaetigt: a.bestaetigt === true, results: Array.isArray(a.results) ? a.results : [] } };
          }
          return e;
        });
        savePending(cur);
      }
      updateMailBadge();
      if (opts.show || (opts.surfaceIfNews && mailUnreadCount() > 0)) renderMail();
    }).catch(function () { updateMailBadge(); if (opts.show) renderMail(); });
  }
  // 🔄 Offene/abgelaufene Fragen ERNEUT stellen (neu aufs Relais) — damit ein
  // jetzt wacher Antworter sie fängt. Genau das „gespeicherte Suche wieder
  // aktivieren" (Marktplatz-Muster). Fail-soft; braucht toNodeId je Eintrag.
  function reAskOpen() {
    var r = rdv();
    if (!r || typeof r.askNode !== "function") { setOut(T("Modul 23 mit Bau 23.B (askNode) nicht geladen.")); return; }
    var toAsk = pruneMail().filter(function (e) { return e.status === "offen" || e.status === "abgelaufen"; });
    if (!toAsk.length) { renderMail(); return; }
    if (outEl) outEl.textContent = T("🔁 Stelle ") + toAsk.length + T(" offene Frage(n) erneut …");
    Promise.all(toAsk.map(function (e) {
      if (!e.toNodeId) return Promise.resolve();
      return Promise.resolve(r.askNode(e.toNodeId, e.text)).then(function (res) {
        var cur = loadPending();
        var upd = (res && res.ok)
          ? { qid: res.qid || e.qid, toNodeId: e.toNodeId, toName: e.toName, endpoint: e.endpoint || null, tries: e.tries || 1, text: e.text, ts: Date.now(), status: "beantwortet", seen: false, answer: { fromName: e.toName, bestaetigt: res.bestaetigt === true, results: Array.isArray(res.results) ? res.results : [] } }
          : { qid: (res && res.qid) || e.qid, toNodeId: e.toNodeId, toName: e.toName, endpoint: e.endpoint || null, tries: (typeof e.tries === "number" ? e.tries : 1) + 1, text: e.text, ts: Date.now(), status: "offen", seen: true };
        var idx = -1;
        for (var i = 0; i < cur.length; i++) { if (cur[i].qid === e.qid) { idx = i; break; } }
        if (idx >= 0) cur[idx] = upd; else cur.unshift(upd);
        savePending(cur);
      }).catch(function () {});
    })).then(function () { updateMailBadge(); renderMail(); });
  }
  function clearMail() { savePending([]); updateMailBadge(); renderMail(); }
  // „vor N min“ aus einem Zeitstempel (lastTs). Fail-soft ohne Stempel.
  function timeAgo(ts) {
    if (typeof ts !== "number" || !isFinite(ts)) return "";
    var s = Math.max(0, Math.round((Date.now() - ts) / 1000));
    if (s < 60) return "gerade eben";
    var m = Math.floor(s / 60);
    if (m < 60) return "vor " + m + " min";
    var h = Math.floor(m / 60);
    if (h < 24) return "vor " + h + " h";
    return "vor " + Math.floor(h / 24) + " d";
  }
  // 🗑 je Eintrag (Klaus 2026-07-12): genau diese Gruppe (qid) aus dem lokalen
  // Briefkasten entfernen — nicht nur „alles leeren“. Reine Speicher-/Anzeige.
  function deleteMailEntry(qid) {
    savePending(loadPending().filter(function (e) { return e.qid !== qid; }));
    updateMailBadge();
    renderMail();
  }
  // Text-Fassung (fail-soft, wenn kein cardsEl da ist — z.B. sehr alter Mount).
  function mailLines(list) {
    var lines = [T("📬 Dein Briefkasten:")];
    list.forEach(function (e) {
      var meta = (e.tries > 1 ? "×" + e.tries + " · " : "") + (timeAgo(e.ts) ? "zuletzt " + timeAgo(e.ts) : "");
      if (e.status === "beantwortet" && e.answer) {
        var res = (e.answer.results || []).map(function (r) { return r.label; }).filter(Boolean);
        lines.push("✓ „" + e.text + "“ → " + (e.answer.fromName || e.toName) + (e.answer.bestaetigt === false ? T(" ⚠ unbestätigt (nicht unterschrieben)") : "") + ": " + (res.length ? res.join(", ") : "(ehrlich leer — nichts Passendes im Buch)") + (meta ? "  (" + meta + ")" : ""));
      } else if (e.status === "abgelaufen") {
        lines.push("🕗 abgelaufen: „" + e.text + "“ an " + e.toName + (meta ? "  (" + meta + ")" : "") + " — „🔁 nochmal fragen“ stellt sie neu.");
      } else {
        lines.push("⏳ offen: „" + e.text + "“ an " + e.toName + (meta ? "  (" + meta + ")" : "") + T(" — warte auf Antwort (hole ich beim Öffnen ab)."));
      }
    });
    return lines.join("\n");
  }
  // Briefkasten-Ansicht: offene / abgelaufene / beantwortete Fragen — je Gruppe
  // EINE Karte mit „×N · zuletzt vor …“, einem 🗑-Knopf (nur diese Gruppe) und —
  // falls die Adresse bekannt ist — „↗ App öffnen“ (Selbst-Suche ohne Warten).
  // Markiert Beantwortetes als gesehen (seen:true) → Zähler runter; beim nächsten
  // pruneMail werden gesehene Beantwortete automatisch entfernt (erledigt → weg).
  function renderMail() {
    var list = pruneMail();
    if (cardsEl) clear(cardsEl);
    if (!list.length) {
      if (outEl) outEl.textContent = T("📬 Keine offenen Fragen. Stelle über „🔎 Antwort holen“ eine Frage an einen Knoten — bleibt er stumm (z.B. gerade zu), bleibt die Frage hier offen und ich hole die Antwort automatisch beim nächsten Öffnen.");
      return;
    }
    // Fail-soft ohne cardsEl: Text-Fassung in outEl (wie zuvor).
    if (!cardsEl) { if (outEl) outEl.textContent = mailLines(list); markMailSeen(); return; }
    if (outEl) outEl.textContent = "";
    var ac = accent();
    var bs = "padding:4px 9px;border-radius:8px;border:1px solid " + ac + ";" +
      "background:rgba(110,231,211,.12);color:#eef2f8;cursor:pointer;font:inherit;font-size:.72rem";
    cardsEl.appendChild(el("div", "color:#9ff7df;margin-bottom:6px", T("📬 Dein Briefkasten (") + list.length + "):"));
    list.forEach(function (e) {
      var rowEl = el("div", "display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:6px 0;padding:6px 8px;" +
        "border:1px solid var(--line,#2a3340);border-radius:8px");
      var info = el("span", "flex:1;min-width:150px");
      if (e.status === "beantwortet" && e.answer) {
        var res = (e.answer.results || []).map(function (r) { return r.label; }).filter(Boolean);
        info.appendChild(el("b", null, "✓ „" + e.text + "“"));
        info.appendChild(el("br"));
        info.appendChild(el("span", "font-size:.72rem;color:#cfe0ff",
          (e.answer.fromName || e.toName) + (e.answer.bestaetigt === false ? T(" ⚠ unbestätigt (nicht unterschrieben)") : "") + ": " + (res.length ? res.join(", ") : "(ehrlich leer — nichts Passendes im Buch)")));
      } else if (e.status === "abgelaufen") {
        info.appendChild(el("b", null, "🕗 „" + e.text + "“"));
        info.appendChild(el("br"));
        info.appendChild(el("span", "font-size:.72rem;color:#9aa7b6",
          "an " + e.toName + " — keiner hat rechtzeitig geantwortet. „🔁 nochmal fragen“ stellt sie neu."));
      } else {
        info.appendChild(el("b", null, "⏳ „" + e.text + "“"));
        info.appendChild(el("br"));
        info.appendChild(el("span", "font-size:.72rem;color:#9aa7b6",
          "an " + e.toName + T(" — warte auf Antwort (hole ich beim Öffnen ab).")));
      }
      // Zähler + Zeit: „×N · zuletzt vor …“ (nur was da ist).
      var metaTxt = (e.tries > 1 ? "×" + e.tries + " · " : "") + (timeAgo(e.ts) ? "zuletzt " + timeAgo(e.ts) : "");
      if (metaTxt) { info.appendChild(el("br")); info.appendChild(el("span", "font-size:.68rem;color:#9aa7b6", metaTxt)); }
      rowEl.appendChild(info);
      // ↗ App öffnen (falls Adresse bekannt) — Selbst-Suche ohne Warten.
      var ep = (typeof e.endpoint === "string") ? e.endpoint.trim() : "";
      if (/^https?:\/\//i.test(ep)) {
        var link = el("a", bs + ";text-decoration:none;display:inline-block", T("↗ App öffnen"));
        link.href = ep; link.target = "_blank"; link.rel = "noopener noreferrer";
        link.title = T("App öffnen (neuer Tab)");
        rowEl.appendChild(link);
      }
      // 🗑 nur diese Gruppe entfernen.
      var del = el("button", bs, "🗑"); del.type = "button";
      del.title = T("Eintrag entfernen");
      (function (qid) { del.addEventListener("click", function () { deleteMailEntry(qid); }); })(e.qid);
      rowEl.appendChild(del);
      cardsEl.appendChild(rowEl);
    });
    markMailSeen();
  }
  // Beantwortetes als gesehen markieren (Zähler runter).
  function markMailSeen() {
    var cur = loadPending().map(function (e) {
      if (e.status === "beantwortet" && !e.seen) { var c = {}; for (var k in e) { if (Object.prototype.hasOwnProperty.call(e, k)) c[k] = e[k]; } c.seen = true; return c; }
      return e;
    });
    savePending(cur);
    updateMailBadge();
  }
  function onMailClick() { recheckMail({ show: true }); }

  var askInputEl = null, answerBtn = null;   // Bau 23.B — Frage-Feld + Antwortrecht-Schalter
  var voiceBtnEl = null, activeRecognizer = null;   // 🎤 Spracheingabe (Modul 21)
  var voiceLangEl = null, voiceLangChosen = null;  // gesprochene Sprache (Wahl + Anzeige)
  var answerFetchBtn = null;   // A11 — „🔎 Antwort holen": bestpassenden Knoten automatisch fragen
  // A11-Last-Schoner (Klaus 2026-07-11, Tablet friert bei Mehrfach-Klick ein):
  // eine laufende Auto-Suche sperrt weitere Klicks, und dieselbe Frage wird nicht
  // sofort erneut eingebettet (Embedding ist teuer). Rein lokal, fail-soft.
  var autoAskBusy = false, lastAutoAskText = null, lastAutoAskTs = 0;
  var AUTOASK_COOLDOWN_MS = 4000;
  var relatedOnly = false;   // „nur verwandte zeigen" (reine Anzeige, Default aus)
  var lastCards = [];        // letzte gelesene Karten (für Re-Render beim Umschalten)

  // KI-Richter (A4/B3, opt-in): die Antworten eines anderen Knoten nach
  // BEDEUTUNG neu beurteilen/sortieren (Modul 04 hybridMatch, BYOK) statt nur
  // nach rohem Cosinus. Default AUS (gratis). Der Schlüssel bleibt NUR im
  // Speicher (nie persistiert, nie ins Repo). Fail-soft: ohne Modul 04 / ohne
  // Schlüssel / bei Fehler bleibt die rohe Cosinus-Reihenfolge. Der
  // 0.80-Andock-Riegel (Modul 05) ist davon UNBERÜHRT — reine Anzeige.
  var kiOn = false, kiProvider = "", kiKey = "";
  var kiToggleEl = null, kiSperrEl = null, kiProvSelEl = null, kiKeyEl = null, kiKeyLinkEl = null;
  var kiSaveBtnEl = null, kiUnlockBtnEl = null;   // 🔒 im Tresor merken / 🔓 entsperren (Modul 20)
  // Anbieter → Seite, auf der man seinen EIGENEN Schlüssel holt. Fremdnutzer-
  // Hilfe (Klaus 2026-07-11): wählt jemand den KI-Richter und hat noch keinen
  // Schlüssel, verlinken wir direkt dorthin — statt „irgendwo in einem anderen
  // Tab suchen". Unbekannter Anbieter → kein Link (fail-soft).
  var KI_KEY_URLS = {
    claude: "https://console.anthropic.com/settings/keys",
    mistral: "https://console.mistral.ai/api-keys/",
    openai: "https://platform.openai.com/api-keys",
    gemini: "https://aistudio.google.com/app/apikey",
    openrouter: "https://openrouter.ai/keys",
  };
  var lastAnswer = null;     // { card, text, res } — für Re-Judge beim Umschalten
  var answerSeq = 0;         // Race-Schutz: nur die neueste Antwort rendern

  function doc() { return global.document; }
  function rdv() { return global.SbkimRendezvous || null; }
  // Modul 03 nur, wenn die Frage-Einbettung (embedQuery) wirklich da ist — A11
  // Auto-Auswahl; fail-soft: ohne Modul 03 rankt rankCardsByQuery nicht und der
  // Aufrufer degradiert auf die Recency-Reihenfolge (frischeste Karte).
  function embedMod() { var e = global.SbkimEmbedding; return (e && typeof e.embedQuery === "function") ? e : null; }
  // Modul 04 nur, wenn der KI-Richter (hybridMatch) wirklich da ist — fail-soft.
  function matchMod() { var m = global.SbkimMatch; return (m && typeof m.hybridMatch === "function") ? m : null; }
  // Modul 02 nur, wenn getOwnSpore wirklich da ist — fail-soft (Stufe 0a).
  function sporeMod() { var s = global.SbkimSpore; return (s && typeof s.getOwnSpore === "function") ? s : null; }

  // Stufe 0a — die zwei Status-Zeilen aktualisieren (Kennung + Speicher-
  // Dauerhaftigkeit). Beide Werte existieren schon im Code; hier werden sie nur
  // gelesen und angezeigt. REINE Anzeige, konsequent fail-soft. Wird beim Mount,
  // beim Öffnen und nach Verbinden/Anmelden/Aufräumen gerufen — die Identität
  // kann gerade erst entstanden sein.
  function refreshStatus() {
    // „Speicher dauerhaft" — true|false|null aus Modul 01 _meta.storagePersisted.
    if (persistValEl) {
      var p = null;
      try { var st = global.SbkimStorage; p = (st && st._meta) ? st._meta.storagePersisted : null; } catch (_e) { p = null; }
      if (p === true) {
        persistValEl.textContent = T("ja"); persistValEl.style.color = "#8fe0b0";
        if (persistHintEl) persistHintEl.style.display = "none";
      } else if (p === false) {
        persistValEl.textContent = T("nein"); persistValEl.style.color = "#e6b980";
        if (persistHintEl) {
          persistHintEl.textContent = T("→ Der Browser darf diesen Speicher später aufräumen — dann wäre deine Kennung weg. Am sichersten: die App auf den Startbildschirm legen (installieren). Eine Sicherung deiner Identität schützt zusätzlich.");
          persistHintEl.style.display = "block";
        }
      } else {
        persistValEl.textContent = T("unbekannt"); persistValEl.style.color = "#9aa7b6";
        if (persistHintEl) persistHintEl.style.display = "none";
      }
    }
    // „Meine Kennung" — aus Modul 02 getOwnSpore() (async, fail-soft).
    if (idValEl) {
      var sp = sporeMod();
      if (!sp) { idValEl.textContent = T("noch keine (erst verbinden)"); return; }
      try {
        Promise.resolve(sp.getOwnSpore()).then(function (own) {
          if (idValEl) idValEl.textContent = (own && own.id) ? own.id : T("noch keine (erst verbinden)");
        }).catch(function () { if (idValEl) idValEl.textContent = T("noch keine (erst verbinden)"); });
      } catch (_e) { idValEl.textContent = T("noch keine (erst verbinden)"); }
    }
  }
  // ==== Stufe 0b — die Identität REPARIERBAR machen (2026-07-30) ====
  //
  // Auslöser (Klaus' Messläufe 2026-07-29/30): eine Kennung kann verschwinden —
  // auch bei „Speicher dauerhaft: ja". Ehrliche Grenze, die darum auch in der
  // Oberfläche steht: eine Räumung durch den Browser lässt sich aus dem Browser
  // heraus NICHT verhindern. Man kann sie nur unwahrscheinlicher machen (App
  // installieren) und den Verlust REPARIERBAR halten (Sicherung).
  //
  // Drei Teile, alle über die öffentlichen Flächen von Modul 02 — die Kern-
  // Module 01/02/05/23 bleiben unangetastet:
  //   1. Sicherung anlegen    (exportBackup: PBKDF2-SHA256 600k + AES-GCM-256)
  //   2. Sicherung einspielen (importBackup — Gegenprobe: ALTE Kennung zurück)
  //   3. Schluss mit stummer Neu-Anlage: ist die Schublade leer, FRAGT der
  //      Verbinden-Knopf erst, statt wortlos eine neue Kennung zu erzeugen.
  // Dazu ein Aufräum-Knopf für die schon entstandenen Mehrfach-Fächer.
  // Konsequent fail-soft (Fremdnutzer-/Marktplatz-Brille): fehlt Modul 02 oder
  // eine Fläche daraus, sagt der Knopf das ehrlich — nie ein Crash, nie ein
  // toter Knopf, die App bleibt voll nutzbar.
  var idBoxEl = null, idHintEl = null, idFormEl = null, werkstattRowEl = null, slotsBtnEl = null;

  function backupStampKey() { return "sbkim_backup_made_" + (cfg.dbSuffix || "default"); }
  function loadBackupStamp() {
    try { return global.localStorage ? global.localStorage.getItem(backupStampKey()) : null; } catch (_e) { return null; }
  }
  function saveBackupStamp(day) {
    try { if (global.localStorage) global.localStorage.setItem(backupStampKey(), day); } catch (_e) { /* fail-soft */ }
  }
  // Modul 02 nur, wenn die Sicherungs-Fläche wirklich da ist — fail-soft.
  function backupMod() {
    var s = global.SbkimSpore;
    return (s && typeof s.exportBackup === "function" && typeof s.importBackup === "function") ? s : null;
  }
  function errText(e) { return (e && e.message) ? e.message : String(e); }
  function isoDay() {
    try { return new Date().toISOString().slice(0, 10); } catch (_e) { return "heute"; }
  }
  /* Der Kennungs-Teil eines Sicherungs-Namens, aus dem Identitäts-Stand.
     base64url ist in Dateinamen unbedenklich (A–Z a–z 0–9 - _). Ist nichts
     bekannt, bleibt der Name schlicht ohne Zusatz — nie „undefined". */
  function kennungsTeil(st) {
    if (!st) return "";
    if (st.slots && st.slots.length > 1) return "_" + st.slots.length + "-Kennungen";
    var s = (typeof st.nodeId === "string") ? st.nodeId.replace(/[^A-Za-z0-9\-_]/g, "") : "";
    return s ? "_" + s.slice(0, 8) : "";
  }
  // Liest den Identitäts-Stand, OHNE etwas anzulegen. `known:false` heißt „Modul
  // 02 fehlt / Lesen ging schief" — dann wird NICHT gefragt und der bisherige
  // Weg läuft unverändert weiter (keine neue Hürde durch ein Lese-Problem).
  function readIdentityState() {
    var s = global.SbkimSpore;
    if (!s || typeof s.listIdentities !== "function") {
      return Promise.resolve({ known: false, slots: [], nodeId: null });
    }
    return Promise.resolve(s.listIdentities()).then(function (slots) {
      slots = Array.isArray(slots) ? slots : [];
      var nidP = (typeof s.getNodeId === "function")
        ? Promise.resolve(s.getNodeId()).catch(function () { return null; })
        : Promise.resolve(null);
      // Klaus' Sichttest 2026-07-30 hat einen HALBEN Zustand ans Licht gebracht:
      // im Fach liegen SCHLÜSSEL, aber noch KEINE Spore (Visitenkarte). Dann
      // sagte die Statuszeile „noch keine Kennung" (sie liest getOwnSpore),
      // während das Einspielen meldete „hier liegt schon eine" (es sieht das
      // Fach) — und die Sicherung scheiterte erst NACH der Passwort-Eingabe mit
      // SporeMissingError. Drei Stellen, drei Antworten. Darum wird der Zustand
      // jetzt gelesen und beim Namen genannt.
      var sporeP = (typeof s.getOwnSpore === "function")
        ? Promise.resolve(s.getOwnSpore()).catch(function () { return null; })
        : Promise.resolve(null);
      return Promise.all([nidP, sporeP]).then(function (r) {
        return {
          known: true, slots: slots, nodeId: r[0] || null,
          hasSpore: !!(r[1] && r[1].id),
        };
      });
    }).catch(function () { return { known: false, slots: [], nodeId: null, hasSpore: false }; });
  }

  function refreshIdentityBox() {
    if (!idHintEl) return;
    readIdentityState().then(function (st) {
      if (!idHintEl) return;
      var stamp = loadBackupStamp();
      var lines = [], warn = false;
      if (st.known && !st.nodeId) {
        lines.push(T("Noch keine Kennung in diesem Browser — „🌐 Mit dem Knotennetz verbinden“ fragt dich vorher."));
        warn = true;
      } else if (st.known && st.nodeId && !st.hasSpore) {
        // Halbe Kennung: Schlüssel da, Visitenkarte fehlt. Kein Fehler, aber
        // auch nicht sicherbar — und der Weg heraus gehört dazu, nicht nur die
        // Feststellung.
        lines.push(T("⚠ Angefangene Kennung: der Schlüssel liegt hier, die Visitenkarte (Spore) fehlt noch.\n") +
          T("Solange sie fehlt, lässt sich nichts sichern. Einmal „🌐 Mit dem Knotennetz verbinden“ ") +
          T("vervollständigt sie — oder im Siegel Schritt 2 „Spore erzeugen“."));
        warn = true;
      } else if (!stamp) {
        lines.push(T("⚠ Für diesen Knoten liegt hier noch KEINE Sicherung. Ohne sie ist ein Verlust nicht reparierbar."));
        warn = true;
      } else {
        lines.push(T("Letzte Sicherung: ") + stamp + T(" (nur hier vermerkt — die Datei selbst musst du aufbewahren)."));
      }
      /* ⚠ EINE KENNUNG, EINE SPORE — und das gehoert HINGESCHRIEBEN.
         Es gibt zwei Orte, an denen signiert wird: die Anmeldung hinter
         „Mit dem Knotennetz verbinden" und Schritt 2 im Siegel. Beide rufen
         `generateOwnSpore` OHNE Fach-Angabe, und Modul 02 nimmt dann das
         aktive — gemessen am 2026-09-16. Es entsteht also nie ein zweiter
         Eintrag im Netz; der zweite Klick ueberschreibt den ersten.
         Wer das nicht weiss, signiert an beiden Stellen und glaubt, er haette
         zwei Knoten. Dieselbe Verwechslung wie bei der Sicherung, nur eine
         Ebene tiefer.
         ⚠ NUR MIT KENNUNG. Steht noch keine da, beantwortet der Satz eine
         Frage, die der Nutzer noch gar nicht hat — und verdraengt die Zeile,
         die ihm sagt, was als Naechstes zu tun ist. */
      if (st.nodeId) {
        lines.push(T("Eine Kennung, eine Spore: im Siegel signierst du dieselbe. Einmal genügt."));
      }
      // Der Aufräum-Knopf erscheint NUR, wenn es mehr als ein Fach gibt. Sonst
      // stünde ein Knopf da, der nichts zu tun hat — und der sich mit dem
      // Alt-Speicher-Aufräumen weiter unten verwechseln ließe.
      if (slotsBtnEl) slotsBtnEl.style.display = (st.slots.length > 1) ? "" : "none";
      if (st.slots.length > 1) {
        lines.push("🗂 " + st.slots.length + T(" Kennungs-Fächer belegt (") + st.slots.join(", ") +
          T(") — Aufräumen behält das aktive."));
        warn = true;
      }
      idHintEl.textContent = lines.join("\n");
      idHintEl.style.color = warn ? "#e6b980" : "#9aa7b6";
    });
    // Das Siegel mountet sein Abzeichen ggf. später als dieses Panel — darum
    // bei jedem Auffrischen erneut nachsehen, ob die Werkstatt erreichbar ist.
    renderWerkstattRow(werkstattRowEl);
  }

  function idBtnCss(primary) {
    return primary
      ? "padding:6px 11px;border-radius:8px;border:1px solid " + accent() + ";background:rgba(110,231,211,.12);color:#eef2f8;cursor:pointer;font:inherit;font-size:.74rem"
      : "padding:6px 11px;border-radius:8px;border:1px solid var(--line,#2a3340);background:transparent;color:#eef2f8;cursor:pointer;font:inherit;font-size:.74rem";
  }
  function idNote(text, warn) {
    var n = el("div", "margin-top:6px;font-size:.72rem;line-height:1.45;white-space:pre-wrap;color:" + (warn ? "#e6b980" : "#8fe0b0"));
    n.textContent = text;
    return n;
  }
  function idField(placeholder, type) {
    var i = el("input", "flex:1;min-width:130px;padding:6px 9px;border-radius:8px;" +
      "border:1px solid rgba(154,167,182,.35);background:rgba(10,16,24,.6);color:#e8eef6;font-size:.78rem");
    i.type = type || "password";
    if (type !== "file") { i.placeholder = placeholder; i.autocomplete = "new-password"; }
    return i;
  }
  function setIdForm(node) {
    if (!idFormEl) return;
    clear(idFormEl);
    if (node) {
      idFormEl.appendChild(node);
      idFormEl.style.display = "block";
      try { if (idBoxEl && idBoxEl.scrollIntoView) idBoxEl.scrollIntoView({ block: "nearest" }); } catch (_e) { /* fail-soft */ }
    } else {
      idFormEl.style.display = "none";
    }
  }
  function idCancelBtn() {
    var b = el("button", idBtnCss(false), T("Abbrechen"));
    b.type = "button";
    b.addEventListener("click", function () { setIdForm(null); });
    return b;
  }

  // Die Sicherungs-Datei ohne Umweg über eine Konsole herunterladen (Klaus'
  // Regel: Knöpfe statt Konsole). Blob-URL wenn möglich, sonst data:-URI.
  function downloadJson(obj, filename) {
    var d = doc();
    if (!d || !d.body) return false;
    var text;
    try { text = JSON.stringify(obj, null, 2); } catch (_e) { return false; }
    var url = null;
    try {
      var B = global.Blob, U = global.URL || global.webkitURL;
      if (B && U && typeof U.createObjectURL === "function") {
        url = U.createObjectURL(new B([text], { type: "application/json" }));
      }
    } catch (_e) { url = null; }
    if (!url) url = "data:application/json;charset=utf-8," + encodeURIComponent(text);
    var a = d.createElement("a");
    a.href = url; a.download = filename; a.style.display = "none";
    d.body.appendChild(a);
    a.click();
    global.setTimeout(function () {
      try { d.body.removeChild(a); } catch (_e) { /* fail-soft */ }
      try { if (url.indexOf("blob:") === 0 && global.URL) global.URL.revokeObjectURL(url); } catch (_e) { /* fail-soft */ }
    }, 0);
    return true;
  }

  // ---- Teil 1: Sicherung anlegen ----
  function openBackupForm() {
    var s = backupMod();
    if (!s) { setIdForm(idNote(T("Modul 02 (Sicherung) ist in dieser App nicht geladen — Sicherung nicht möglich."), true)); return; }
    // Erst prüfen, dann fragen: ohne Visitenkarte (Spore) kann Modul 02 gar kein
    // Backup schreiben. Es dem Nutzer VOR der Passwort-Eingabe sagen, statt ihn
    // zweimal tippen zu lassen und dann zu scheitern (Klaus' Sichttest 2026-07-30).
    readIdentityState().then(function (st) {
      if (st.known && st.nodeId && !st.hasSpore) {
        setIdForm(idNote(T("Noch nichts zu sichern: der Schlüssel liegt hier, aber die Visitenkarte (Spore) fehlt.\n") +
          T("Einmal „🌐 Mit dem Knotennetz verbinden“ vervollständigt die Kennung — oder im Siegel Schritt 2 ") +
          T("„Spore erzeugen“. Danach lässt sie sich sichern."), true));
        return;
      }
      buildBackupForm(s);
    });
  }
  function buildBackupForm(s) {
    var box = el("div", "");
    box.appendChild(el("div", "font-size:.72rem;color:#9aa7b6;line-height:1.45",
      T("Passwort für die Sicherungs-Datei (mindestens 8 Zeichen). Ohne dieses Passwort ist die Datei wertlos — es wird nirgends gespeichert, auch nicht hier.")));
    var row = el("div", "display:flex;gap:6px;flex-wrap:wrap;margin-top:6px");
    var p1 = idField("Passwort"), p2 = idField(T("Passwort wiederholen"));
    row.appendChild(p1); row.appendChild(p2);
    box.appendChild(row);
    var row2 = el("div", "display:flex;gap:6px;flex-wrap:wrap;margin-top:6px");
    var go = el("button", idBtnCss(true), T("💾 Datei erzeugen")); go.type = "button";
    row2.appendChild(go); row2.appendChild(idCancelBtn());
    box.appendChild(row2);
    go.addEventListener("click", function () {
      var pw = String(p1.value || "");
      if (pw.length < 8) { box.appendChild(idNote(T("Passwort zu kurz — mindestens 8 Zeichen."), true)); return; }
      if (pw !== String(p2.value || "")) { box.appendChild(idNote(T("Die beiden Passwörter sind nicht gleich."), true)); return; }
      go.disabled = true;
      box.appendChild(idNote(T("→ Verschlüssele die Sicherung … (das dauert bewusst einen Moment)"), false));
      Promise.all([s.exportBackup(pw), readIdentityState()]).then(function (r) {
        var blob = r[0], st = r[1];
        /* ⚠ DER NAME NENNT DIE KENNUNG (Klaus 2026-09-15). Vorher stand dort nur
           der Tag — zwei Sicherungen DESSELBEN Tages ergaben denselben Namen, und
           der Browser hängte ein „_1" an. Bei MEHREREN Fächern eine Kennung
           herauszugreifen wäre eine Behauptung darüber, welche die wichtige ist;
           dann steht die Anzahl da. Der Name ist ein HINWEIS, kein Beweis. */
        var name = "sbkim-sicherung-" + (cfg.dbSuffix || "knoten") + "-" + isoDay()
          + kennungsTeil(st) + ".json";
        var ok = downloadJson(blob, name);
        saveBackupStamp(isoDay());
        refreshIdentityBox();
        setIdForm(idNote(ok
          /* ⚠ DIESELBE DATEI WIE IM SIEGEL. Beide Wege rufen dasselbe
             `SbkimSpore.exportBackup` — wer hier und dort drueckt, hat zwei
             Dateien mit gleichem Inhalt und haelt sie fuer zwei Sicherungen.
             Der Vermerk „Letzte Sicherung" zieht seit dem 2026-09-16 aus
             beiden Wegen nach; gesagt wurde es bis jetzt nirgends. */
          ? T("✓ Sicherung erzeugt: ") + name + T("\nBewahre die Datei getrennt vom Gerät auf. Mit ihr und dem Passwort ist eine verlorene Kennung wiederherstellbar.") + T("\nDas ist dieselbe Sicherung wie im Siegel — eine Datei genügt.")
          : T("✓ Sicherung erzeugt, aber der Download ging in diesem Browser nicht. Bitte nochmal versuchen."), !ok));
      }).catch(function (e) {
        go.disabled = false;
        box.appendChild(idNote(T("✗ Sicherung fehlgeschlagen: ") + errText(e), true));
      });
    });
    setIdForm(box);
  }

  // ---- Teil 2: Sicherung einspielen ----
  function runImport(blob, pw, force) {
    var s = backupMod();
    if (!s) { setIdForm(idNote(T("Modul 02 (Sicherung) ist in dieser App nicht geladen."), true)); return; }
    setIdForm(idNote(T("→ Spiele die Sicherung ein …"), false));
    Promise.resolve(s.importBackup(blob, pw, force ? { force: true } : undefined)).then(function () {
      refreshStatus();
      refreshIdentityBox();
      setIdForm(idNote(T("✓ Sicherung eingespielt — die Kennung aus der Datei ist wieder aktiv.\nOben unter „Meine Kennung“ steht sie jetzt. Danach einmal „🌐 Mit dem Knotennetz verbinden“, damit die Visitenkarte wieder im Raum hängt."), false));
    }).catch(function (e) {
      if (e && e.name === "BackupOverwriteError") {
        // Der Normalfall nach einem Verlust: es liegt bereits eine (neue)
        // Kennung im Fach. Ersetzen ist gewollt — aber nur ausdrücklich.
        var box = el("div", "");
        box.appendChild(idNote(T("In diesem Browser liegt schon eine Kennung. Einspielen ERSETZT sie durch die aus der Datei.\nDie jetzige Kennung ist danach weg — andere Knoten kennen wieder die alte."), true));
        var row = el("div", "display:flex;gap:6px;flex-wrap:wrap;margin-top:6px");
        var yes = el("button", idBtnCss(true), T("📥 Ja, ersetzen")); yes.type = "button";
        yes.addEventListener("click", function () { runImport(blob, pw, true); });
        row.appendChild(yes); row.appendChild(idCancelBtn());
        box.appendChild(row);
        setIdForm(box);
        return;
      }
      setIdForm(idNote("✗ Einspielen fehlgeschlagen: " + errText(e) +
        T("\n(Häufigster Grund: falsches Passwort oder eine Datei, die keine SBKIM-Sicherung ist.)"), true));
    });
  }
  function openImportForm() {
    if (!backupMod()) { setIdForm(idNote(T("Modul 02 (Sicherung) ist in dieser App nicht geladen — Einspielen nicht möglich."), true)); return; }
    var box = el("div", "");
    box.appendChild(el("div", "font-size:.72rem;color:#9aa7b6;line-height:1.45",
      T("Sicherungs-Datei wählen und ihr Passwort eingeben. Danach ist die Kennung aus der Datei wieder die deine.")));
    var fileIn = idField("", "file");
    fileIn.accept = ".json,application/json";
    fileIn.style.cssText += ";padding:4px";
    var frow = el("div", "display:flex;gap:6px;flex-wrap:wrap;margin-top:6px");
    frow.appendChild(fileIn);
    box.appendChild(frow);
    var prow = el("div", "display:flex;gap:6px;flex-wrap:wrap;margin-top:6px");
    var pw = idField(T("Passwort der Datei"));
    prow.appendChild(pw);
    box.appendChild(prow);
    var row2 = el("div", "display:flex;gap:6px;flex-wrap:wrap;margin-top:6px");
    var go = el("button", idBtnCss(true), T("📥 Einspielen")); go.type = "button";
    row2.appendChild(go); row2.appendChild(idCancelBtn());
    box.appendChild(row2);
    go.addEventListener("click", function () {
      var f = (fileIn.files && fileIn.files[0]) ? fileIn.files[0] : null;
      if (!f) { box.appendChild(idNote(T("Erst eine Datei wählen."), true)); return; }
      if (String(pw.value || "").length < 8) { box.appendChild(idNote(T("Passwort fehlt (mindestens 8 Zeichen)."), true)); return; }
      var FR = global.FileReader;
      if (!FR) { box.appendChild(idNote(T("Dieser Browser kann keine Datei lesen (FileReader fehlt)."), true)); return; }
      var r = new FR();
      r.onerror = function () { box.appendChild(idNote(T("Datei konnte nicht gelesen werden."), true)); };
      r.onload = function () {
        var blob;
        try { blob = JSON.parse(String(r.result || "")); }
        catch (_e) { box.appendChild(idNote(T("Das ist keine lesbare JSON-Sicherung."), true)); return; }
        runImport(blob, String(pw.value || ""), false);
      };
      try { r.readAsText(f); } catch (_e) { box.appendChild(idNote(T("Datei konnte nicht gelesen werden."), true)); }
    });
    setIdForm(box);
  }

  // ---- Aufräumen: Mehrfach-Fächer entfernen, aktives behalten ----
  function openCleanupForm() {
    var s = global.SbkimSpore;
    if (!s || typeof s.listIdentities !== "function" || typeof s.removeIdentity !== "function" ||
        typeof s.getActiveIdentityKey !== "function") {
      setIdForm(idNote(T("Modul 02 (Identitäts-Fächer) ist in dieser App nicht geladen."), true));
      return;
    }
    setIdForm(idNote(T("→ Lese die Fächer …"), false));
    Promise.resolve(s.listIdentities()).then(function (slots) {
      slots = Array.isArray(slots) ? slots : [];
      if (slots.length < 2) { setIdForm(idNote(T("Nichts aufzuräumen — es gibt nur ein Fach."), false)); return null; }
      return Promise.resolve(s.getActiveIdentityKey()).then(function (active) {
        var others = slots.filter(function (k) { return k !== active; });
        if (others.length === 0) { setIdForm(idNote(T("Nichts aufzuräumen — nur das aktive Fach ist belegt."), false)); return; }
        var box = el("div", "");
        box.appendChild(idNote(T("Aktives Fach BLEIBT: ") + active +
          "\nEntfernt werden: " + others.join(", ") +
          T("\nDas ist nicht umkehrbar. Wenn du unsicher bist: erst „💾 Sicherung anlegen“."), true));
        var row = el("div", "display:flex;gap:6px;flex-wrap:wrap;margin-top:6px");
        var yes = el("button", idBtnCss(true), T("🧹 Ja, alte Fächer entfernen")); yes.type = "button";
        yes.addEventListener("click", function () {
          setIdForm(idNote("→ Entferne " + others.length + T(" Fach/Fächer …"), false));
          var chain = Promise.resolve(), removed = 0, failed = [];
          others.forEach(function (k) {
            chain = chain.then(function () {
              return Promise.resolve(s.removeIdentity(k)).then(function () { removed++; },
                function (e) { failed.push(k + " (" + errText(e) + ")"); });
            });
          });
          chain.then(function () {
            refreshStatus();
            refreshIdentityBox();
            setIdForm(idNote("✓ " + removed + T(" Fach/Fächer entfernt. Aktive Kennung unverändert: ") + active +
              (failed.length ? T("\n⚠ Nicht entfernt: ") + failed.join(", ") : ""), failed.length > 0));
          });
        });
        row.appendChild(yes); row.appendChild(idCancelBtn());
        box.appendChild(row);
        setIdForm(box);
      });
    }).catch(function (e) { setIdForm(idNote(T("✗ Fächer lesen fehlgeschlagen: ") + errText(e), true)); });
  }

  // ---- Werkstatt-Verweis (Klaus' Arbeitsteilung 2026-07-30) ----
  // „Das Netz-Panel ist die Alltagsansicht — was gerade los ist, wer da ist.
  //  Sehe ich, dass etwas fehlt, gehe ich ins Siegel: dort liegt das ganze
  //  Werkzeug (erzeugen · Spore signieren · wechseln · sichern · zurückholen)."
  // Darum steht hier nur das Nötigste für den Alltag plus ein Weg dorthin.
  // Fail-soft: ohne Siegel (Forker, fremde App) fehlt der Knopf, der Hinweis
  // bleibt weg — nie ein toter Knopf.
  function siegelBadge() {
    var d = doc();
    if (!d || typeof d.getElementById !== "function") return null;
    try { return d.getElementById("sbkim-siegel-badge"); } catch (_e) { return null; }
  }
  function renderWerkstattRow(row) {
    if (!row) return;
    clear(row);
    var badge = siegelBadge();
    if (!badge) { row.style.display = "none"; return; }
    row.style.display = "block";
    row.appendChild(el("div", "color:#7e8b9a;font-size:.7rem;line-height:1.45",
      T("Hier steht nur das Nötigste für den Alltag. Das ganze Werkzeug — Identität erzeugen, wechseln, sichern, zurückholen — liegt im Siegel.")));
    var b = el("button", idBtnCss(false) + ";margin-top:5px", T("🏅 Werkstatt im Siegel öffnen"));
    b.type = "button";
    b.title = T("Siegel öffnen");
    b.addEventListener("click", function () {
      var t = siegelBadge();
      if (!t) { setIdForm(idNote(T("Das Siegel ist in dieser App nicht geladen."), true)); return; }
      try { t.click(); } catch (_e) { setIdForm(idNote(T("Das Siegel ließ sich nicht öffnen — bitte das Siegel-Abzeichen direkt anklicken."), true)); }
    });
    row.appendChild(b);
  }

  // ---- Teil 3: keine stumme Neu-Anlage — erst fragen ----
  function askBeforeCreate() {
    var box = el("div", "");
    box.appendChild(idNote(T("In diesem Browser ist für diese App noch KEINE Kennung hinterlegt.\n") +
      T("Eine neue Kennung ist NICHT dieselbe wie eine frühere — andere Knoten sehen dich danach als neuen Knoten.\n") +
      T("Hast du eine Sicherung, spiel sie lieber ein."), true));
    var row = el("div", "display:flex;gap:6px;flex-wrap:wrap;margin-top:6px");
    var neu = el("button", idBtnCss(true), T("🆕 Neue Kennung anlegen")); neu.type = "button";
    neu.addEventListener("click", function () { setIdForm(null); onConnect({ skipIdentityGate: true }); });
    var imp = el("button", idBtnCss(false), T("📥 Sicherung einspielen")); imp.type = "button";
    imp.addEventListener("click", function () { openImportForm(); });
    row.appendChild(neu); row.appendChild(imp); row.appendChild(idCancelBtn());
    box.appendChild(row);
    setIdForm(box);
  }

  // Anbieter-Liste aus Modul 04 (id/label/region), EU-gefiltert bei cfg.euOnly.
  function kiProviders() {
    var m = matchMod();
    var list = (m && m._meta && Array.isArray(m._meta.hybridProviders)) ? m._meta.hybridProviders : [];
    return list.filter(function (p) { return cfg.euOnly ? (p.region === "eu") : true; });
  }
  function accent() { return cfg.accent || "var(--accent,#6ee7d3)"; }

  function el(tag, css, text) {
    var d = doc();
    var e = d.createElement(tag);
    if (css) e.style.cssText = css;
    if (text != null) e.textContent = text;
    return e;
  }

  // ---- Eigener Tooltip statt nativem `title` (Klaus 2026-07-12) ----
  // Native title-Tooltips landen im Split-Screen/DeX oft halb hinter dem Panel
  // (der Browser platziert sie selbst). Wir übernehmen die Platzierung: `title`
  // → `data-sbtip`, nativen Tooltip AUS; eigener Tooltip am <body> (position:fixed,
  // entkommt jedem overflow/z-index), unter dem Element, in den Viewport geklemmt,
  // über allem (z-index max). DOM-only, fail-soft.
  var _tipEl = null;
  // An/Aus-Schalter für Tooltips (Klaus 2026-07-12). Zustand in localStorage,
  // übersteht Reload; generischer Schlüssel, damit weitere Module ihn ehren können.
  var TIPS_OFF_KEY = "sbkim_tips_off";
  function tipsEnabled() {
    try { return global.localStorage.getItem(TIPS_OFF_KEY) !== "1"; } catch (_e) { return true; }
  }
  function setTipsOff(off) {
    try { global.localStorage.setItem(TIPS_OFF_KEY, off ? "1" : "0"); } catch (_e) { /* fail-soft */ }
  }
  function ensureTipEl() {
    if (_tipEl && _tipEl.parentNode) return _tipEl;
    var d = doc();
    if (!d || !d.body) return null;
    _tipEl = d.createElement("div");
    _tipEl.setAttribute("role", "tooltip");
    _tipEl.style.cssText = "position:fixed;z-index:2147483647;max-width:min(320px,80vw);" +
      "background:rgba(15,18,28,.97);color:#eef2f8;font:500 .72rem/1.4 var(--mono,system-ui,sans-serif);" +
      "padding:6px 9px;border:1px solid rgba(255,255,255,.18);border-radius:8px;" +
      "box-shadow:0 6px 22px rgba(0,0,0,.55);pointer-events:none;opacity:0;transition:opacity .12s;display:none";
    d.body.appendChild(_tipEl);
    return _tipEl;
  }
  function showTip(target, text) {
    if (!tipsEnabled()) return;   // Tooltips per Schalter aus
    var t = ensureTipEl();
    if (!t || !text || !target || typeof target.getBoundingClientRect !== "function") return;
    t.textContent = text;
    t.style.display = "block";
    var r = target.getBoundingClientRect();
    var vw = global.innerWidth || 1024, vh = global.innerHeight || 768;
    var tw = t.offsetWidth, th = t.offsetHeight;
    var left = Math.max(6, Math.min(r.left, vw - tw - 6));
    var top = r.bottom + 6;
    if (top + th > vh - 6) top = Math.max(6, r.top - th - 6); // kein Platz unten → oben
    t.style.left = left + "px";
    t.style.top = top + "px";
    t.style.opacity = "1";
  }
  function hideTip() { if (_tipEl) { _tipEl.style.opacity = "0"; _tipEl.style.display = "none"; } }
  // Alle nativen `title` unter root (inkl. root selbst) auf den eigenen Tooltip
  // umstellen: Text nach data-sbtip, title entfernen, Hover/Focus-Listener setzen.
  function adoptTips(root) {
    try {
      if (!root || typeof root.querySelectorAll !== "function") return;
      var list = [];
      if (root.getAttribute && root.getAttribute("title")) list.push(root);
      var nodes = root.querySelectorAll("[title]");
      for (var i = 0; i < nodes.length; i++) list.push(nodes[i]);
      list.forEach(function (elm) {
        var txt = elm.getAttribute("title");
        if (txt == null) return;
        elm.setAttribute("data-sbtip", txt);
        elm.removeAttribute("title"); // nativen Browser-Tooltip abschalten
        elm.addEventListener("mouseenter", function () { showTip(elm, elm.getAttribute("data-sbtip")); });
        elm.addEventListener("mouseleave", hideTip);
        elm.addEventListener("focus", function () { showTip(elm, elm.getAttribute("data-sbtip")); });
        elm.addEventListener("blur", hideTip);
        elm.addEventListener("pointerdown", hideTip);
      });
    } catch (_e) { /* fail-soft — dann bleibt es beim Label ohne Tooltip */ }
  }

  // ── Kollision mit der Lampen-Leiste (Modul 17) auf schmalen Schirmen ────────
  // Befund 2026-08-03 (gemessen an BookLedgerPro, 412 px breit): die Lampen-
  // Leiste sitzt unten rechts, wird mit allen vier Lampen aber so breit, dass
  // sie bis an den linken Rand reicht. Der 🌐-Knopf sitzt unten links — und lag
  // damit MITTEN AUF der Leiste. Der Prüfer meldete beide Elemente zugleich
  // ("teilweise verdeckt", nur 8,2 px der LEBT-Lampe blieben frei); mit dem
  // Finger war die Lampe nicht mehr zu treffen.
  //
  // Klaus' Entscheid 2026-08-03: der 🌐-Knopf rückt hoch, die Leiste bleibt, wo
  // sie ist. Nur unterhalb von 560 px — darüber stehen beide nebeneinander und
  // es ändert sich nichts. 78 px = 16 px Abstand der Leiste vom Rand + rund
  // 56 px Leisten-Höhe + 6 px Luft.
  //
  // Warum als eingehängte Regel und nicht am Knopf: die Position steht inline
  // am Element, und inline schlägt jedes Stylesheet — nur `!important` in einer
  // Medien-Abfrage kommt dagegen an. Sie greift ausdrücklich NUR bei den beiden
  // unteren Ecken (`data-ecke-unten`); wer den Knopf oben verankert, ist von der
  // Leiste ohnehin weit weg. Fail-soft: ohne `head` passiert schlicht nichts.
  var RDV_STIL_ID = "sbkim-rdv-stil";
  function stilEinhaengen() {
    var d = doc();
    if (!d || !d.head || d.getElementById(RDV_STIL_ID)) return;
    try {
      var st = d.createElement("style");
      st.id = RDV_STIL_ID;
      st.textContent =
        "@media (max-width: 560px){" +
        "#sbkim-rdv-btn[data-ecke-unten=\"1\"]{bottom:78px !important;}" +
        "}";
      d.head.appendChild(st);
    } catch (e) { /* fail-soft: ohne die Regel ueberlappt es nur wieder */ }
  }

  function cornerCss(corner, panel) {
    var off = panel ? "64px" : "14px";
    switch (corner) {
      case "br": return "right:14px;bottom:" + off;
      case "tl": return "left:14px;top:" + off;
      case "tr": return "right:14px;top:" + off;
      case "bl":
      default: return "left:14px;bottom:" + off;
    }
  }

  function setOut(text) { if (outEl) outEl.textContent = text; if (cardsEl) clear(cardsEl); }
  function appendOut(text) { if (outEl) outEl.textContent += text; }

  // Relais-Antwort (Modul 05b, 2026-10-14): „im Raum" heißt erst, dass ein
  // Relais OK true gemeldet hat. Ein offener Socket allein beweist das nicht.
  // Jede Ablehnung wird mit Relais und Grund genannt (nur textContent).
  function imRaum(res) { return !!(res && res.bestaetigung && res.bestaetigung.stand === "ja"); }
  function ablehnungen(res) {
    var b = res && res.bestaetigung, z = "";
    if (!b || !Array.isArray(b.relais)) return z;
    b.relais.forEach(function (r) {
      if (r.ergebnis === "abgelehnt") z += T("  ✗ Relais lehnt ab: ") + r.relay + " — " + (r.grund || T("ohne Grund")) + "\n";
    });
    return z;
  }
  function ohneBestaetigung() {
    return T("⚠ Angemeldet, Bestätigung fehlt — kein Relais hat binnen der Frist geantwortet. Ob deine Visitenkarte hängt, ist nicht belegt.\n");
  }
  function clear(node) { while (node && node.firstChild) node.removeChild(node.firstChild); }

  // PFLICHT (Klaus 2026-07-08): jede Operation, die das ~30-MB-Embedding-Modell
  // laden kann (Verbinden / Nur-neu-anmelden / „Wer ist im Raum?" — über
  // getOwnLiveSpore/createIdentity), zeigt einen Prozent-Balken im Panel. Ohne
  // ihn wirkt die Seite eingefroren (Modell-Laden > 12 s) und wird zu früh
  // geschlossen. Quelle: Modul-03-Event sbkim:embedding-progress.
  var _progHandler = null, _progBase = "";
  function startModelProgress(baseText) {
    _progBase = baseText || "";
    if (_progHandler || !outEl) return;
    _progHandler = function (ev) {
      var dd = ev && ev.detail; if (!dd || !outEl) return;
      if (typeof dd.progress === "number" && isFinite(dd.progress)) {
        var pct = Math.max(0, Math.min(100, Math.round(dd.progress)));
        var filled = Math.round(pct / 5);
        var bar = new Array(filled + 1).join("█") + new Array(20 - filled + 1).join("░");
        outEl.textContent = _progBase + T("\nSprach-Modell lädt  ") + bar + "  " + pct + " %" +
          "\n(einmalig ~30 MB — kann am Tablet 1–2 Min dauern, bitte offen lassen)";
      } else if (dd.status === "done" || dd.status === "ready") {
        outEl.textContent = _progBase + T("\nSprach-Modell geladen ✓");
      }
    };
    try { global.addEventListener("sbkim:embedding-progress", _progHandler); } catch (_e) {}
  }
  function stopModelProgress() {
    if (!_progHandler) return;
    try { global.removeEventListener("sbkim:embedding-progress", _progHandler); } catch (_e) {}
    _progHandler = null;
  }

  // ---- Flying-Widget: frei verschiebbar + minimierbar (Klaus 2026-07-10) ----
  // Das „Mit dem Knotennetz verbinden"-Panel klebte in einer Ecke und verdeckte die
  // Seite. Jetzt: an der Kopfzeile frei ziehbar, per „–" zur Blase minimierbar,
  // Position in localStorage gemerkt. Bubble ⇄ Panel teilen sich EINE Position.
  var POS_KEY = "sbkim_rdv_ui_pos";
  function loadPos() {
    try {
      var s = global.localStorage.getItem(POS_KEY);
      if (!s) return null;
      var p = JSON.parse(s);
      if (p && typeof p.x === "number" && typeof p.y === "number") return p;
    } catch (_e) {}
    return null;
  }
  function savePos(x, y) {
    try { global.localStorage.setItem(POS_KEY, JSON.stringify({ x: Math.round(x), y: Math.round(y) })); } catch (_e) {}
  }
  function clampInts(x, y, node) {
    // Frei fliegend (Klaus 2026-07-24): das Element darf über jeden Rand ragen,
    // solange ein greifbarer Streifen (KEEP) sichtbar bleibt. Vorher verlangte die
    // Klemme, dass das GANZE Panel auf den Schirm passt — ein hohes Panel klemmte
    // dann vertikal fest (nur horizontal verschiebbar). Oben nie ganz raus, weil
    // die Kopfzeile der Ziehgriff ist.
    //
    // ⚠ WAAGERECHT gilt das NICHT MEHR (Klaus 2026-08-11: „der selbe Bug ist
    // überall, auch auf den iOS-Handys"). Gemessen im echten Browser:
    //
    //   1100 px  Panel @980..1400 (420 breit)  →  nur 120 px sichtbar
    //    500 px  Blase @980..1045              →  sichtbar −480 px (ganz weg)
    //
    // Ein 420 px breites Panel, geklemmt auf `vw - 56`, zeigt einen 56 px
    // schmalen, hohen Streifen am rechten Rand — genau das, was Klaus als
    // „wandert nach rechts und ist schmaler" beschrieben hat. Und auf dem
    // Handy war der Knopf gar nicht mehr zu treffen.
    //
    // Klaus' Entscheid von 2026-07-24 bleibt trotzdem gültig — er zielte auf
    // die HÖHE: ein hohes Panel soll über den unteren Rand ragen dürfen, statt
    // senkrecht festzukleben. Genau diese Hälfte bleibt. Waagerecht passt das
    // Panel dagegen IMMER (`width:min(420px,92vw)`), also gibt es keinen Grund,
    // es halb aus dem Bild zu schieben: was hineinpasst, bleibt ganz drin.
    var vw = global.innerWidth || 1024, vh = global.innerHeight || 768;
    var w = (node && node.offsetWidth) || 60;
    var KEEP = 56;
    var loX, hiX;
    if (w + 8 <= vw) { loX = 4; hiX = Math.max(loX, vw - w - 4); }   // passt → ganz sichtbar
    else { loX = Math.min(4, KEEP - w); hiX = Math.max(loX, vw - KEEP); } // breiter als der Schirm
    var loY = 4, hiY = Math.max(loY, vh - KEEP);
    return { x: Math.min(Math.max(loX, x), hiX), y: Math.min(Math.max(loY, y), hiY) };
  }
  function applyPos(node, p) {
    if (!node || !p) return;
    /* ⚠ WER EINE FREIE LAGE BEKOMMT, GEHOERT NICHT MEHR IN DIE LEISTE
       (Klaus 2026-09-08). Ein angedockter Knopf steht `position:static` im
       Fluss — `left`/`top` waeren dort wirkungslos, und der Knopf bliebe
       kleben, obwohl der Finger ihn zieht. Das Loesen steht deshalb HIER und
       nicht nur im Zieh-Weg: jede Stelle, die eine Lage setzt (Ziehen,
       Minimieren, gemerkte Lage beim Laden), meint eine freie Lage. */
    if (node === btnEl && angedockt) abdocken();
    node.style.left = p.x + "px"; node.style.top = p.y + "px";
    node.style.right = "auto"; node.style.bottom = "auto";
    // ⚠ Und das Ecken-Merkmal abnehmen (Klaus 2026-08-11, zweiter Befund:
    // „das Mizel ist immer noch son langer Container … in Kombination mit dem
    // Minimieren").
    //
    // Die Regel `#sbkim-rdv-btn[data-ecke-unten="1"]{bottom:78px !important}`
    // hebt einen in der UNTEREN ECKE verankerten Knopf über die Lampen-Leiste.
    // `!important` schlaegt aber auch das `bottom:auto`, das eine Zeile darueber
    // inline gesetzt wird. Sobald hier eine freie Position anliegt, gelten also
    // `top` UND `bottom` gleichzeitig — und ein `position:fixed`-Element mit
    // beidem zieht sich ueber die ganze Hoehe dazwischen. Genau das: ein
    // fingerbreiter, schirmhoher Kasten mit der Schrift in der Mitte, auf zwei
    // Geraeten fotografiert. Nur unter 560 px, und nur nachdem eine Position
    // gesetzt wurde (Ziehen, Minimieren, gemerkte Position beim Laden) — darum
    // sah es beim ersten Aufruf richtig aus.
    //
    // Wer frei positioniert ist, steht nicht mehr in der Ecke; die Ausnahme fuer
    // die Ecke gilt fuer ihn nicht mehr. Zurueck kommt sie beim naechsten Laden
    // ohne gemerkte Position — dann steht der Knopf wieder in der Ecke.
    try { if (node.removeAttribute) node.removeAttribute("data-ecke-unten"); } catch (_e) {}
  }
  /*
   * ══ EIN FESTER PLATZ IN DER LEISTE (Klaus 2026-09-08) ════════════════════
   *
   * „Das ist dir auch schon aufgefallen, dass die Mycelkarte immer irgendwo
   *  rumliegt, wenn ich die App öffne. Setz sie bitte an eine feste Stelle in
   *  der Navileiste oben. Und wenn ich sie mit der Maus anklicke und bewegen
   *  möchte, dann kann ich die wie ein Flying Widget in den freien Raum
   *  stellen. … und das in jeder App, denn es taucht immer wieder auf, dass
   *  diese Mycelkarte irgendwo was abdeckt."
   *
   * Bis hierher war der Knopf IMMER `position:fixed` in einer Ecke — er lag
   * also über allem, was dort stand. In PWA Toolpoint verdeckte er den
   * Markennamen: zu lesen war „…A Toolpoint".
   *
   * ⚠ DIE SEITE BIETET DEN PLATZ AN, DAS MODUL SUCHT IHN SICH NICHT.
   * Ein Modul, das sich selbst eine Stelle in einer fremden Leiste aussucht
   * („das erste <nav>", „das Element mit der Klasse …"), rät — und rät in der
   * nächsten App falsch. Die Seite setzt `data-sbkim-mycel-platz` an die
   * Stelle, an der sie ihn haben will; findet das Modul keine, bleibt alles
   * wie bisher. **Fail-soft: eine App ohne Leiste merkt von dieser Änderung
   * nichts.**
   *
   * ⚠ UND EINE GEMERKTE LAGE GEWINNT. Wer den Knopf einmal gezogen hat, will
   * ihn dort haben — sonst spränge er beim nächsten Laden in die Leiste
   * zurück, und das Ziehen wäre folgenlos.
   */
  var ANKER_WAHL = "[data-sbkim-mycel-platz]";
  var angedockt = false;
  var dockSichtbar = function () {};   /* wird beim Bau des Panels gesetzt */

  function findeAnker() {
    try { var d = doc(); return d && d.querySelector ? d.querySelector(ANKER_WAHL) : null; }
    catch (_e) { return null; }
  }

  /* In die Leiste hängen: im Fluss stehen, nicht darüber schweben. */
  function andocken() {
    var platz = findeAnker();
    if (!platz || !btnEl) return false;
    try {
      btnEl.style.position = "static";
      btnEl.style.left = ""; btnEl.style.top = "";
      btnEl.style.right = ""; btnEl.style.bottom = "";
      /* Der Schatten trug die Blase über der Seite — im Fluss wäre er nur
         Ballast, und die Leiste hat ihren eigenen Grund. */
      btnEl.style.boxShadow = "none";
      btnEl.removeAttribute("data-ecke-unten");
      btnEl.setAttribute("data-sbkim-angedockt", "1");
      platz.appendChild(btnEl);
      angedockt = true;
      dockSichtbar();
      return true;
    } catch (_e) { return false; }
  }

  /* Aus der Leiste lösen: zurück in den <body>, wieder frei fliegend.
     ⚠ DIE LAGE WIRD VORHER GEMESSEN, sonst springt der Knopf beim ersten
     Ziehen an eine fremde Stelle: `getBoundingClientRect` liefert danach die
     Lage im Body, nicht die in der Leiste. */
  function abdocken() {
    if (!angedockt || !btnEl) return null;
    var r = null;
    try { r = btnEl.getBoundingClientRect(); } catch (_e) {}
    try {
      var d = doc();
      btnEl.style.position = "fixed";
      btnEl.style.boxShadow = "0 4px 14px rgba(0,0,0,.35)";
      btnEl.removeAttribute("data-sbkim-angedockt");
      if (d && d.body) d.body.appendChild(btnEl);
      angedockt = false;
      if (r) { btnEl.style.left = r.left + "px"; btnEl.style.top = r.top + "px";
               btnEl.style.right = "auto"; btnEl.style.bottom = "auto"; }
    } catch (_e) {}
    dockSichtbar();
    return r;
  }

  /*
   * ══ AN DER OBEREN LEISTE EINRASTEN (Klaus 2026-09-30) ═══════════════════
   *
   * „… automatisch verankert, wenn ich das oben an die Navi-Leiste hänge,
   *  egal welche … so dass ich das dann auch wieder abnehmen kann."
   *
   * Loslassen oben an der Leiste: bietet die Seite einen Platz an
   * (`data-sbkim-mycel-platz`), geht der Knopf wie bisher HINEIN. Sonst
   * rastet er ÜBER der Leiste ein: gemerkt wird die Seite (links/rechts) und
   * der Abstand zu diesem Rand, die Höhe kommt bei jedem Zeichnen aus der
   * Leiste. Eine freie Lage in Pixeln wanderte bei jeder Fenstergröße.
   *
   * ⚠ TAFEL-EVOLUTION, BENANNT: „die Seite bietet den Platz an" gilt weiter
   * für das HINEINHÄNGEN. Für das Schweben über einer Leiste sucht das Modul
   * sie jetzt selbst — Klaus will es „egal welche". Gesucht wird:
   * `data-sbkim-leiste` · sonst ein fest/klebend oben stehendes Element über
   * mindestens die halbe Breite · sonst die Fensteroberkante. In die fremde
   * Leiste wird dabei nichts gehängt.
   */
  var OBEN_FANG_PX = 24;
  function obenGueltig(o) {
    if (!o || typeof o !== "object") return null;
    if (o.seite !== "links" && o.seite !== "rechts") return null;
    var a = Number(o.abstand);
    if (!isFinite(a) || a < 0) return null;
    return { seite: o.seite, abstand: Math.round(a) };
  }
  function findeObereLeiste() {
    var d = doc();
    if (!d) return null;
    try { var ang = d.querySelector("[data-sbkim-leiste]"); if (ang) return ang; } catch (_e) {}
    if (typeof d.elementsFromPoint !== "function") return null;
    var vw = global.innerWidth || 1024;
    var xs = [0.1, 0.5, 0.9], ys = [2, 10];
    for (var i = 0; i < xs.length; i++) for (var j = 0; j < ys.length; j++) {
      var liste = [];
      try { liste = d.elementsFromPoint(Math.round(vw * xs[i]), ys[j]) || []; } catch (_e) {}
      for (var k = 0; k < liste.length; k++) {
        var n = liste[k];
        while (n && n.nodeType === 1 && n !== d.body && n !== d.documentElement) {
          var eigen = false;
          try { eigen = String(n.id || "").indexOf("sbkim") === 0; } catch (_e) {}
          if (!eigen) {
            var cs = null;
            try { cs = global.getComputedStyle(n); } catch (_e) {}
            if (cs && (cs.position === "fixed" || cs.position === "sticky")) {
              var r = n.getBoundingClientRect();
              if (r.top <= 4 && r.width >= vw * 0.5 && r.height >= 20 && r.height <= 200) return n;
            }
          }
          n = n.parentNode;
        }
      }
    }
    return null;
  }
  function obereKante() {
    var l = findeObereLeiste();
    if (!l) return { top: 0, bottom: 0, leiste: null };
    var r = l.getBoundingClientRect();
    return { top: Math.max(0, r.top), bottom: Math.max(0, r.bottom), leiste: l };
  }
  /* Aus Seite+Abstand die Lage in Pixeln — bei JEDEM Zeichnen neu. */
  function obenPunkt(ob, node) {
    var k = obereKante();
    var vw = global.innerWidth || 1024;
    var w = (node && node.offsetWidth) || 60, h = (node && node.offsetHeight) || 32;
    var a = Math.min(ob.abstand, Math.max(0, vw - w - 4));
    var x = ob.seite === "links" ? a : vw - w - a;
    var y = k.leiste ? k.top + Math.max(0, (k.bottom - k.top - h) / 2) : 4;
    return { x: Math.round(Math.max(0, x)), y: Math.round(y) };
  }
  /* Rechts eingerastet wird über `right` gesetzt, nicht über `left`: die
     Blase ändert ihre Breite mit dem Fenster (schmal → kurze Beschriftung),
     und ein aus der alten Breite gerechnetes `left` stünde danach um genau
     diesen Unterschied falsch (gemessen: 20 px). */
  function setzeOben(ob) {
    var op = obenPunkt(ob, btnEl);
    applyPos(btnEl, op);
    if (ob.seite === "rechts") {
      var vw = global.innerWidth || 1024, w = btnEl.offsetWidth || 60;
      btnEl.style.left = "auto";
      btnEl.style.right = Math.min(ob.abstand, Math.max(0, vw - w - 4)) + "px";
    }
    btnEl.setAttribute("data-sbkim-oben", ob.seite);
    saveOben(ob, op);
    return op;
  }
  function istOben(r) { return r && r.top <= obereKante().bottom + OBEN_FANG_PX; }
  function obenAus(r) {
    var vw = global.innerWidth || 1024;
    return (r.left + r.width / 2) < vw / 2
      ? { seite: "links", abstand: Math.max(0, Math.round(r.left)) }
      : { seite: "rechts", abstand: Math.max(0, Math.round(vw - r.right)) };
  }
  function saveOben(ob, p) {
    try { global.localStorage.setItem(POS_KEY, JSON.stringify({ x: p.x, y: p.y, oben: ob })); } catch (_e) {}
  }

  function makeDraggable(node, handle) {
    handle = handle || node;
    handle.style.touchAction = "none";
    var sx = 0, sy = 0, ox = 0, oy = 0, moved = false, dragging = false;
    handle.addEventListener("pointerdown", function (ev) {
      /* ⚠ NICHT NUR DAS ZIEL, SONDERN SEINE VORFAHREN (Klaus 2026-09-23:
         „lässt sich nicht minimieren oder schließen, und die Tooltips ein und
         aus funktioniert auch nicht"). Eine Seiten-Übersetzung (Chrome/Samsung
         „Übersetzen") wickelt den Knopftext in <font><font>…</font></font>.
         Das Ziel ist dann das <font>, nicht der Knopf — die alte Prüfung auf
         `tg.tagName` liess den Zug starten, der Pointer-Capture zog den Klick
         auf die Kopfzeile, und –, ✕ und 💬 waren tot. Gemessen in Alis
         Moderaum; Probe: tests/smoke_bau23_uebersetzung.mjs. Darum zaehlt
         der naechste bedienbare Vorfahr bis hinauf zum Griff. */
      var tg = ev.target;
      if (tg && tg.nodeType !== 1) tg = tg.parentNode;
      var bedienbar = null;
      try { bedienbar = tg && tg.closest ? tg.closest("button,input,textarea,a,select") : null; } catch (_e) {}
      if (bedienbar && bedienbar !== handle && handle.contains(bedienbar)) return;
      dragging = true; moved = false;
      var r = node.getBoundingClientRect();
      ox = r.left; oy = r.top; sx = ev.clientX; sy = ev.clientY;
      try { handle.setPointerCapture(ev.pointerId); } catch (_e) {}
    });
    handle.addEventListener("pointermove", function (ev) {
      if (!dragging) return;
      var dx = ev.clientX - sx, dy = ev.clientY - sy;
      if (!moved && (Math.abs(dx) > 4 || Math.abs(dy) > 4)) {
        moved = true;
        /*
         * ⚠ DAS UMHAENGEN IM DOM ZERSTOERT DEN POINTER-CAPTURE (gemessen
         * 2026-09-08). Der angedockte Knopf steht in der Leiste; ihn zu loesen
         * heisst, ihn per `appendChild` in den <body> zu verschieben — und ein
         * Element, das aus dem DOM genommen und neu eingehaengt wird, verliert
         * seinen Capture. Gemessen am Ereignis-Mitschnitt: nach `pointerdown`
         * kam genau EIN `pointermove`, danach nichts mehr, kein `pointerup`.
         *
         * Die Folge war still und teuer: der Knopf blieb dort liegen, wo der
         * erste Schritt ihn hinsetzte, und `end()` lief nie — die Lage wurde
         * NIE GEMERKT. Beim naechsten Laden sprang er in die Leiste zurueck,
         * und das Ziehen war folgenlos. Genau die Zusicherung, die eine Zeile
         * weiter oben steht („eine gemerkte Lage gewinnt").
         *
         * Deshalb: erst loesen, DANN den Capture erneuern — und beides hier,
         * beim ersten echten Schritt. Ein Loesen schon im `pointerdown` waere
         * falsch: ein blosser Klick soll das Panel oeffnen, nicht den Knopf
         * aus der Leiste reissen.
         */
        if (node === btnEl && angedockt) {
          abdocken();
          try { handle.setPointerCapture(ev.pointerId); } catch (_e) {}
        }
      }
      if (!moved) return;
      applyPos(node, clampInts(ox + dx, oy + dy, node));
      ev.preventDefault();
    });
    function end(ev) {
      if (!dragging) return;
      dragging = false;
      try { handle.releasePointerCapture(ev.pointerId); } catch (_e) {}
      if (moved) {
        var r = node.getBoundingClientRect();
        /* Oben an der Leiste losgelassen → einrasten (nur der Knopf). */
        if (node === btnEl && istOben(r)) {
          if (findeAnker()) {
            try { global.localStorage.removeItem(POS_KEY); } catch (_e) {}
            andocken();
            return;
          }
          var op = setzeOben(obenAus(r));
          if (panelEl) applyPos(panelEl, op);
          return;
        }
        if (node === btnEl) btnEl.removeAttribute("data-sbkim-oben");
        var c = clampInts(r.left, r.top, node);
        savePos(c.x, c.y);
        if (node === panelEl && btnEl) applyPos(btnEl, c);
        if (node === btnEl && panelEl) applyPos(panelEl, c);
      }
    }
    handle.addEventListener("pointerup", end);
    handle.addEventListener("pointercancel", end);
    // Nach einem Zug den nachfolgenden Klick verschlucken (Bubble ist ein Button).
    node.addEventListener("click", function (ev) {
      if (moved) { ev.stopPropagation(); ev.preventDefault(); moved = false; }
    }, true);
  }

  // ---- Eigenes Netz: Einstellung „Netz" (Schritt 2, 2026-10-13, INTERFACES) ----
  // Die Regeln stehen in Modul 23 (prüfen, speichern, anwenden); hier steht nur
  // die Oberfläche und das Weitergeben per Link. Ein zweiter Prüfer hier liefe
  // gegen den in Modul 23 auseinander.
  var NETZ_LINK_MARKE = "#sbkim-netz=";
  var netBoxEl = null, netLageEl = null, netNameEl = null, netRelayEl = null, netCodeEl = null,
      netMsgEl = null, netJoinEl = null, netLinkEl = null, netAdminEl = null;
  var netGrund = null;          // Grund einer ungültigen GESPEICHERTEN Einstellung
  var netGestartet = false;

  function netzB64(text) {
    var u = new TextEncoder().encode(text), s = "";
    for (var i = 0; i < u.length; i++) s += String.fromCharCode(u[i]);
    return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function netzAusB64(b) {
    var t = String(b).replace(/-/g, "+").replace(/_/g, "/");
    while (t.length % 4) t += "=";
    var s = atob(t), u = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
    return new TextDecoder().decode(u);
  }
  // Der Code steht im FRAGMENT — ein Fragment geht nie an einen Server.
  function netzLink(setting) {
    var basis = "";
    try { basis = String(global.location.href).split("#")[0]; } catch (_e) {}
    var o = { v: 1, n: setting.name, r: setting.relay, c: setting.code };
    if (setting.admin) o.a = setting.admin;   // S5 Teil 2: Netzadmin reist mit
    return basis + NETZ_LINK_MARKE + netzB64(JSON.stringify(o));
  }
  function netzAusLink(hash) {
    if (typeof hash !== "string" || hash.indexOf(NETZ_LINK_MARKE) !== 0) return null;
    try {
      var o = JSON.parse(netzAusB64(hash.slice(NETZ_LINK_MARKE.length)));
      if (!o || o.v !== 1) return null;
      var s = { name: o.n, relay: o.r, code: o.c, auto: true };
      if (typeof o.a === "string" && o.a) s.admin = o.a;
      return s;
    } catch (_e) { return null; }
  }
  // Die Adresse putzen, damit der Code nicht in Verlauf und Lesezeichen bleibt.
  function netzAdressePutzen() {
    try {
      var h = global.history, l = global.location;
      if (h && typeof h.replaceState === "function") h.replaceState(null, "", String(l.href).split("#")[0]);
      else l.hash = "";
    } catch (_e) {}
  }

  function netzLage() {
    var r = rdv(), m = null;
    try { m = r && r._meta; } catch (_e) {}
    var lage = (m && m.network) || "oeffentlich";
    var gespeichert = null;
    try { var st = r && typeof r.readNetwork === "function" ? r.readNetwork() : null; if (st && st.ok) gespeichert = st.setting; } catch (_e) {}
    return { lage: lage, grund: netGrund || (m && m.networkReason) || null, setting: gespeichert };
  }
  function netzZeigen() {
    var z = netzLage(), text;
    if (z.lage === "eigen" && z.setting) text = T("🔒 Eigenes Netz: ") + z.setting.name + " · " + z.setting.relay;
    else if (z.lage === "eigen") text = T("🔒 Eigenes Netz");
    else if (z.lage === "ungueltig") text = T("⚠ Netz-Einstellung ungültig — es wird nicht verbunden: ") + (z.grund || "");
    else if (z.lage === "wird-abgeleitet") text = T("… Netz-Code wird gelesen");
    else if (z.lage === "raum") text = T("Eigener Raum ohne Code (nicht verschlüsselt)");
    else text = T("🌐 Öffentliches Netz (Vorgabe)");
    if (netLageEl) { netLageEl.textContent = text;
    netLageEl.setAttribute("data-lage", z.lage);
    };
    if (btnEl) btnEl.setAttribute("data-sbkim-netz", z.lage);
    return z;
  }
  function netzMeldung(text) { if (netMsgEl) netMsgEl.textContent = text || ""; }
  function netzAusFeldern() {
    return { name: netNameEl ? netNameEl.value : "", relay: netRelayEl ? netRelayEl.value.trim() : "",
      code: netCodeEl ? netCodeEl.value : "", admin: netAdminEl ? netAdminEl.value.trim() : "", auto: true };
  }
  function netzFelderFuellen(s) {
    if (!s) return;
    if (netNameEl) netNameEl.value = s.name || "";
    if (netRelayEl) netRelayEl.value = s.relay || "";
    if (netCodeEl) netCodeEl.value = s.code || "";
    if (netAdminEl) netAdminEl.value = s.admin || "";
  }

  // Übernehmen: speichern UND anwenden; im eigenen Netz danach verbinden.
  function netzUebernehmen(setting) {
    var r = ensureRdv();
    if (!r || typeof r.saveNetwork !== "function") {
      netzMeldung(T("Diese Version von Modul 23 kennt kein eigenes Netz."));
      return Promise.resolve({ ok: false });
    }
    var sv = r.saveNetwork(setting);
    if (!sv.ok) { netzMeldung("✗ " + sv.reason); return Promise.resolve(sv); }
    netGrund = null;
    netzMeldung(T("… Netz-Code wird gelesen"));
    return r.applyNetwork(sv.setting).then(function (res) {
      netzZeigen();
      if (!res.ok) { netzMeldung("✗ " + (res.reason || "")); return res; }
      netzFelderFuellen(sv.setting);
      netzMeldung(T("✓ Übernommen. Diese App verbindet sich jetzt und bei jedem Öffnen mit diesem Netz."));
      if (sv.setting.auto) onConnect({ auto: true });
      return res;
    });
  }
  function netzZurueck() {
    var r = ensureRdv();
    if (!r || typeof r.applyNetwork !== "function") return Promise.resolve({ ok: false });
    r.clearNetwork();
    netGrund = null;
    return r.applyNetwork(null).then(function (res) {
      netzZeigen();
      netzMeldung(T("Zurück im öffentlichen Netz. Verbunden wird erst auf deinen Knopfdruck."));
      return res;
    });
  }
  function netzLinkZeigen() {
    var r = ensureRdv();
    if (!r || typeof r.checkNetSetting !== "function") return null;
    var c = r.checkNetSetting(netzAusFeldern());
    if (!c.ok) { netzMeldung("✗ " + c.reason); return null; }
    var link = netzLink(c.setting);
    if (netLinkEl) { netLinkEl.value = link; netLinkEl.style.display = ""; }
    var kopiert = false;
    try {
      if (global.navigator && global.navigator.clipboard && typeof global.navigator.clipboard.writeText === "function") {
        global.navigator.clipboard.writeText(link).then(function () {}, function () {});
        kopiert = true;
      }
    } catch (_e) {}
    netzMeldung((kopiert ? T("✓ Link kopiert. ") : T("Link unten markieren und kopieren. ")) +
      T("Wer den Link hat, ist im Netz — nur an eigene Geräte weitergeben."));
    return link;
  }
  // Ein Netz-Link wurde geöffnet: fragen, nie still übernehmen.
  function netzBeitrittFragen(setting) {
    if (!netJoinEl) return;
    while (netJoinEl.firstChild) netJoinEl.removeChild(netJoinEl.firstChild);
    netJoinEl.style.display = "block";
    netJoinEl.appendChild(el("div", "margin-bottom:6px", T("Diesem Netz beitreten?")));
    netJoinEl.appendChild(el("div", "color:#c7d2de", String(setting.name || "") + " · " + String(setting.relay || "")));
    var zeile = el("div", "display:flex;gap:6px;flex-wrap:wrap;margin-top:6px");
    var ja = el("button", idBtnCss(true), T("Beitreten"));
    ja.type = "button";
    ja.setAttribute("data-sbkim-netz-ja", "");
    var nein = el("button", idBtnCss(false), T("Nicht beitreten"));
    nein.type = "button";
    nein.setAttribute("data-sbkim-netz-nein", "");
    ja.addEventListener("click", function () { netJoinEl.style.display = "none"; netzUebernehmen(setting); });
    nein.addEventListener("click", function () { netJoinEl.style.display = "none"; netzMeldung(T("Nicht beigetreten. Es bleibt bei der bisherigen Einstellung.")); });
    zeile.appendChild(ja); zeile.appendChild(nein);
    netJoinEl.appendChild(zeile);
    if (netBoxEl) netBoxEl.open = true;
    show();
  }

  // ---- S5 Teil 2: Bürgen (INTERFACES § Modul 23 S5 Teil 2) ----
  // Die Regeln (prüfen, Kette, Ablauf, Widerruf) stehen in Modul 23; hier nur
  // die Oberfläche. Fremde Namen und Texte gehen nur über textContent.
  var buergBoxEl = null, buergAdminEl = null, buergKontakteEl = null, buergMsgEl = null;
  function kopieren(text) {
    try {
      if (global.navigator && global.navigator.clipboard && typeof global.navigator.clipboard.writeText === "function") {
        global.navigator.clipboard.writeText(text).then(function () {}, function () {});
      }
    } catch (_e) {}
  }
  function bauBuergenFeld(c) {
    var r = ensureRdv();
    var f = el("div", "flex-basis:100%;margin-top:6px;padding:7px 9px;border-radius:8px;border:1px solid rgba(154,167,182,.3);" +
      "background:rgba(10,16,24,.45);font-size:.72rem;line-height:1.5");
    f.setAttribute("data-sbkim-buergen-feld", "");
    var nr = el("div", "font:.78rem/1.4 var(--mono,monospace);color:#eef2f8;word-break:break-word", T("… Sicherheitsnummer wird berechnet"));
    nr.setAttribute("data-sbkim-sas", "");
    f.appendChild(nr);
    if (r && typeof r.vouchSafetyNumber === "function") {
      r.vouchSafetyNumber(c && c.spore).then(function (x) {
        nr.textContent = x && x.ok ? T("Sicherheitsnummer: ") + x.number : "✗ " + ((x && x.reason) || "");
        if (x && x.ok) nr.setAttribute("data-sbkim-sas-wert", x.number);
      }, function (e) { nr.textContent = "✗ " + errText(e); });
    } else nr.textContent = "✗ " + T("Diese Version von Modul 23 kann keine Sicherheitsnummer rechnen.");
    f.appendChild(el("div", "color:#9aa7b6;margin:3px 0",
      T("Vergleicht diese Nummer auf einem zweiten Weg (Telefon, persönlich). Die andere App zeigt dieselbe Nummer, wenn die Karte wirklich zu der Person gehört, die ihr kennt.")));
    var lab = el("label", "display:flex;gap:6px;align-items:center;margin:4px 0;color:#eef2f8");
    var hak = el("input");
    hak.type = "checkbox";
    hak.setAttribute("data-sbkim-sas-ok", "");
    lab.appendChild(hak); lab.appendChild(el("span", null, T("Die Nummer stimmt überein")));
    f.appendChild(lab);
    var name = el("input", "width:100%;box-sizing:border-box;margin:2px 0 6px;padding:5px 8px;border-radius:8px;" +
      "border:1px solid rgba(154,167,182,.35);background:rgba(10,16,24,.6);color:#eef2f8;font:inherit");
    name.maxLength = 60; name.setAttribute("placeholder", T("Name (nur bei dir gespeichert)"));
    name.setAttribute("data-sbkim-kontakt-name", "");
    f.appendChild(name);
    var zeile = el("div", "display:flex;gap:6px;flex-wrap:wrap");
    var sign = el("button", idBtnCss(true), T("✍ Empfehlung unterschreiben")); sign.type = "button";
    sign.setAttribute("data-sbkim-buergen-sign", "");
    var merk = el("button", idBtnCss(false), T("📇 Als eigenen Kontakt merken")); merk.type = "button";
    merk.setAttribute("data-sbkim-kontakt-merken", "");
    var weg = el("button", idBtnCss(false), T("↩ Empfehlung widerrufen")); weg.type = "button";
    weg.setAttribute("data-sbkim-widerruf", "");
    zeile.appendChild(sign); zeile.appendChild(merk); zeile.appendChild(weg);
    f.appendChild(zeile);
    var grund = el("input", "width:100%;box-sizing:border-box;margin:6px 0 0;padding:5px 8px;border-radius:8px;" +
      "border:1px solid rgba(154,167,182,.35);background:rgba(10,16,24,.6);color:#eef2f8;font:inherit");
    grund.maxLength = 200; grund.setAttribute("placeholder", T("Grund des Widerrufs (Pflicht, wird mit unterschrieben)"));
    grund.setAttribute("data-sbkim-widerruf-grund", "");
    f.appendChild(grund);
    var text = el("textarea", "display:none;width:100%;box-sizing:border-box;margin-top:6px;min-height:70px;padding:5px 8px;" +
      "border-radius:8px;border:1px solid rgba(154,167,182,.35);background:rgba(10,16,24,.6);color:#eef2f8;font:.68rem/1.35 var(--mono,monospace)");
    text.readOnly = true; text.setAttribute("data-sbkim-buergen-text", "");
    f.appendChild(text);
    var msg = el("div", "margin-top:4px;color:#9aa7b6;white-space:pre-wrap");
    msg.setAttribute("data-sbkim-buergen-meldung", "");
    f.appendChild(msg);
    var id = c && c.nodeId;
    sign.addEventListener("click", function () {
      if (!hak.checked) { msg.textContent = T("Erst die Sicherheitsnummer vergleichen und den Haken setzen."); return; }
      if (!r || typeof r.createVouch !== "function") return;
      r.createVouch(id).then(function (x) {
        if (!x || !x.ok) { msg.textContent = "✗ " + ((x && x.reason) || ""); return; }
        var t = JSON.stringify(typeof r.vouchPassOn === "function" ? r.vouchPassOn(x.zettel) : [x.zettel]);
        text.value = t; text.style.display = "";
        kopieren(t);
        msg.textContent = T("✓ Unterschrieben. Deine Karte trägt die Empfehlung im Raum mit; die andere App holt sie von selbst ab, wenn sie „👥 Wer ist im Raum?“ drückt. Klappt das nicht: diesen Text geben, sie fügt ihn unter „🤝 Empfehlungen“ ein.");
      }, function (e) { msg.textContent = "✗ " + errText(e); });
    });
    merk.addEventListener("click", function () {
      if (!hak.checked) { msg.textContent = T("Erst die Sicherheitsnummer vergleichen und den Haken setzen."); return; }
      if (!r || typeof r.saveVouchContacts !== "function") return;
      var liste = (r.loadVouchContacts() || []).filter(function (k) { return k.nodeId !== id; });
      liste.push({ nodeId: id, name: String(name.value || "").trim().slice(0, 60) });
      var x = r.saveVouchContacts(liste);
      msg.textContent = x && x.ok ? T("✓ Als eigenen Kontakt gemerkt. Empfehlungen dieser Kennung zählen jetzt bei dir.") : "✗ " + ((x && x.reason) || "");
      buergenZeigen();
    });
    weg.addEventListener("click", function () {
      if (!r || typeof r.createRevocation !== "function") return;
      var g = String(grund.value || "").trim();          // S5b: ohne Grund kein Widerruf
      if (!g) { msg.textContent = T("Ein Widerruf braucht einen Grund."); return; }
      r.createRevocation(id, g).then(function (x) {
        if (!x || !x.ok) { msg.textContent = "✗ " + ((x && x.reason) || ""); return null; }
        return r.addCarried(x.zettel).then(function (y) {
          msg.textContent = y && y.ok ? T("✓ Widerrufen. Der Widerruf reist mit deiner nächsten Anmeldung im Raum.") : "✗ " + ((y && y.reason) || "");
        });
      }).then(null, function (e) { msg.textContent = "✗ " + errText(e); });
    });
    return f;
  }
  // S5b: Hinweis 30 Tage vor dem Ablauf (Modul 23 vouchExpiring) — Name nur
  // aus den eigenen Kontakten, sonst die Kennung; alles als Text.
  var buergAblaufEl = null, buergSummaryEl = null, buergNurEl = null;
  function ablaufZeigen() {
    var r = rdv();
    if (!buergAblaufEl || !r || typeof r.vouchExpiring !== "function") return Promise.resolve([]);
    return r.vouchExpiring().then(function (liste) {
      clear(buergAblaufEl);
      liste = Array.isArray(liste) ? liste : [];
      var kontakte = [];
      try { kontakte = typeof r.loadVouchContacts === "function" ? r.loadVouchContacts() : []; } catch (_e) { kontakte = []; }
      liste.forEach(function (x) {
        var wer = String(x.voucher || "").slice(0, 12) + "…";
        kontakte.forEach(function (k) { if (k.nodeId === x.voucher && k.name) wer = k.name + " · " + wer; });
        var d = new Date(x.exp * 1000);
        var z = el("div", "margin:4px 0;color:#f5c26b", T("⏳ Empfehlung von ") + wer + T(" läuft am ") +
          d.toISOString().slice(0, 10) + T(" ab. Verlängerung beim Empfehlenden anfragen; nur er kann neu unterschreiben."));
        z.setAttribute("data-sbkim-ablauf", String(x.voucher || ""));
        buergAblaufEl.appendChild(z);
      });
      if (buergSummaryEl) buergSummaryEl.textContent = T("🤝 Empfehlungen") + (liste.length ? T(" · ⏳ läuft bald ab") : "");
      return liste;
    }, function () { return []; });
  }
  function buergenZeigen() {
    var r = rdv();
    ablaufZeigen();
    if (buergNurEl) {
      try { buergNurEl.checked = !!(r && typeof r.answerOnlyVouched === "function" && r.answerOnlyVouched()); } catch (_e) {}
    }
    if (buergAdminEl) {
      var a = null;
      try { a = r && typeof r.currentNetAdmin === "function" ? r.currentNetAdmin() : null; } catch (_e) { a = null; }
      buergAdminEl.textContent = T("Netzadmin dieses Netzes: ") + (a ? a.slice(0, 12) + "…" +
        (netzLage().lage === "oeffentlich" ? T(" (Sage-Protokol, offenes Mycel)") : "") : T("keiner"));
      buergAdminEl.setAttribute("data-sbkim-netzadmin", a || "");
    }
    if (!buergKontakteEl) return;
    clear(buergKontakteEl);
    var liste = [];
    try { liste = r && typeof r.loadVouchContacts === "function" ? r.loadVouchContacts() : []; } catch (_e) { liste = []; }
    if (!liste.length) { buergKontakteEl.appendChild(el("div", "color:#7e8b9a", T("Noch keine eigenen Kontakte."))); return; }
    liste.forEach(function (k) {
      var z = el("div", "display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin:3px 0");
      z.setAttribute("data-sbkim-kontakt", k.nodeId);
      var t = el("span", "flex:1;min-width:120px");
      if (k.name) { t.appendChild(el("b", null, k.name)); t.appendChild(el("br")); }
      t.appendChild(el("span", "font:.64rem/1.3 var(--mono,monospace);color:#9aa7b6;word-break:break-all", k.nodeId));
      z.appendChild(t);
      var b = el("button", idBtnCss(false), T("entfernen")); b.type = "button";
      b.setAttribute("data-sbkim-kontakt-weg", "");
      b.addEventListener("click", function () {
        r.saveVouchContacts(r.loadVouchContacts().filter(function (x) { return x.nodeId !== k.nodeId; }));
        buergenZeigen();
      });
      z.appendChild(b);
      buergKontakteEl.appendChild(z);
    });
  }
  function buergenEinfuegen(roh) {
    var r = ensureRdv();
    var o;
    try { o = JSON.parse(String(roh || "")); } catch (_e) { o = null; }
    var liste = Array.isArray(o) ? o : (o && typeof o === "object" ? [o] : null);
    if (!liste || !liste.length || !r || typeof r.addCarried !== "function") {
      if (buergMsgEl) buergMsgEl.textContent = T("✗ Der Text ist keine Empfehlung.");
      return Promise.resolve({ ok: 0, bad: 0 });
    }
    liste = liste.slice(0, 16);
    var gut = 0, schlecht = 0;
    return liste.reduce(function (p, z) {
      return p.then(function () {
        return r.addCarried(z).then(function (x) { if (x && x.ok) gut++; else schlecht++; }, function () { schlecht++; });
      });
    }, Promise.resolve()).then(function () {
      if (buergMsgEl) buergMsgEl.textContent = T("Übernommen: ") + gut + T(" · ungültig: ") + schlecht;
      return { ok: gut, bad: schlecht };
    });
  }
  // ---- S4: Sperrliste (INTERFACES § Modul 23 S4) ----
  // Regeln in Modul 23; hier nur Anzeige, Einfügen, Kopieren und — nur für den
  // Netzadmin — der Knopf je Karte. Fremde Texte nur über textContent.
  var sperrBoxEl = null, sperrStandEl = null, sperrMsgEl = null, sperrAdminEl = null;
  var istNetzadminP = null;
  function istNetzadmin() {
    if (istNetzadminP) return istNetzadminP;
    var r = rdv(), sp = sporeMod();
    istNetzadminP = (r && sp && typeof r.currentNetAdmin === "function")
      ? Promise.resolve(sp.getOwnSpore()).then(function (own) {
          var a = r.currentNetAdmin();
          return !!(own && own.id && a && own.id === a);
        }, function () { return false; })
      : Promise.resolve(false);
    setTimeout(function () { istNetzadminP = null; }, 5000);
    return istNetzadminP;
  }
  function sperreZeigen() {
    var r = ensureRdv();
    if (!sperrStandEl || !r || typeof r.currentBlocklist !== "function") return Promise.resolve();
    return r.currentBlocklist().then(function (b) {
      if (b.stand === "gueltig") {
        sperrStandEl.textContent = T("Gesperrt: ") + b.ids.length + T(" Kennung(en) · Stand ") +
          new Date(b.ts * 1000).toISOString().slice(0, 16).replace("T", " ") + " UTC";
      } else if (b.stand === "nicht-pruefbar") {
        sperrStandEl.textContent = T("Sperrliste nicht prüfbar (Modul 02 fehlt) — niemand ist gesperrt.");
      } else sperrStandEl.textContent = T("Keine gültige Sperrliste — niemand ist gesperrt.");
      sperrStandEl.setAttribute("data-sbkim-sperre-stand", b.stand);
      sperrStandEl.setAttribute("data-sbkim-sperre-zahl", String(b.ids.length));
      return istNetzadmin().then(function (ja) {
        if (sperrAdminEl) sperrAdminEl.style.display = ja ? "" : "none";
      });
    }, function (e) { sperrStandEl.textContent = "✗ " + errText(e); });
  }
  function sperreEinfuegen(roh) {
    var r = ensureRdv();
    var o; try { o = JSON.parse(String(roh || "")); } catch (_e) { o = null; }
    if (!o || typeof o !== "object" || Array.isArray(o) || !r || typeof r.addBlocklist !== "function") {
      if (sperrMsgEl) sperrMsgEl.textContent = "✗ " + T("Keine gültige Sperrliste — niemand ist gesperrt.");
      return Promise.resolve({ ok: false });
    }
    return r.addBlocklist(o).then(function (x) {
      if (sperrMsgEl) sperrMsgEl.textContent = x && x.ok ? (x.newer ? T("✓ Übernommen.") : T("Schon bekannt (nicht neuer).")) : "✗ " + ((x && x.reason) || "");
      return sperreZeigen().then(function () { return x || { ok: false }; });
    }, function (e) { if (sperrMsgEl) sperrMsgEl.textContent = "✗ " + errText(e); return { ok: false }; });
  }
  function bauSperrBox() {
    sperrBoxEl = el("details", "margin:0 0 10px;padding:8px 10px;border-radius:8px;" +
      "border:1px solid rgba(154,167,182,.22);background:rgba(10,16,24,.35);font-size:.74rem;line-height:1.5");
    sperrBoxEl.setAttribute("data-sbkim-sperre-box", "");
    sperrBoxEl.appendChild(el("summary", "cursor:pointer;color:#c7d2de", T("⛔ Sperrliste")));
    sperrStandEl = el("div", "margin:6px 0;color:#eef2f8;word-break:break-word");
    sperrBoxEl.appendChild(sperrStandEl);
    sperrAdminEl = el("div", "display:none;margin:4px 0;color:#9ff7df", T("Du bist der Netzadmin dieses Netzes: an jeder Karte steht „⛔ Sperren“."));
    sperrAdminEl.setAttribute("data-sbkim-sperre-admin", "");
    sperrBoxEl.appendChild(sperrAdminEl);
    sperrBoxEl.appendChild(el("div", "color:#9aa7b6", T("Erhaltene Sperrliste einfügen")));
    var ein = el("textarea", "width:100%;box-sizing:border-box;margin:3px 0 6px;min-height:52px;padding:5px 8px;border-radius:8px;" +
      "border:1px solid rgba(154,167,182,.35);background:rgba(10,16,24,.6);color:#eef2f8;font:.68rem/1.35 var(--mono,monospace)");
    ein.setAttribute("data-sbkim-sperre-einfuegen", "");
    sperrBoxEl.appendChild(ein);
    var zeile = el("div", "display:flex;gap:6px;flex-wrap:wrap");
    var ok = el("button", idBtnCss(true), T("✓ Sperrliste übernehmen")); ok.type = "button";
    ok.setAttribute("data-sbkim-sperre-uebernehmen", "");
    ok.addEventListener("click", function () { sperreEinfuegen(ein.value).then(function (x) { if (x && x.ok) ein.value = ""; }); });
    var kop = el("button", idBtnCss(false), T("📋 Liste kopieren")); kop.type = "button";
    kop.setAttribute("data-sbkim-sperre-kopieren", "");
    kop.addEventListener("click", function () {
      var r = ensureRdv();
      if (!r || typeof r.currentBlocklist !== "function") return;
      r.currentBlocklist().then(function (b) {
        if (!b.zettel) { if (sperrMsgEl) sperrMsgEl.textContent = T("Keine gültige Sperrliste — niemand ist gesperrt."); return; }
        kopieren(JSON.stringify(b.zettel));
        if (sperrMsgEl) sperrMsgEl.textContent = T("✓ Kopiert. Für die Ablage in Sage: sbkim/sperrliste.json.");
      });
    });
    zeile.appendChild(ok); zeile.appendChild(kop);
    sperrBoxEl.appendChild(zeile);
    sperrMsgEl = el("div", "margin-top:4px;color:#9aa7b6;white-space:pre-wrap");
    sperrMsgEl.setAttribute("data-sbkim-sperre-meldung", "");
    sperrBoxEl.appendChild(sperrMsgEl);
    sperrBoxEl.appendChild(el("div", "margin-top:6px;color:#7e8b9a;font-size:.7rem;line-height:1.45",
      T("Die Sperrliste unterschreibt nur der Netzadmin dieses Netzes. Gesperrte Kennungen erscheinen nicht auf der Karte, ihre Fragen werden nicht beantwortet und ihre Antworten verworfen. Die Liste ist öffentlich und reist auf den Karten im Raum mit; jede App prüft die Unterschrift selbst.")));
    sperrBoxEl.addEventListener("toggle", function () { if (sperrBoxEl.open) { configModule(); sperreZeigen(); } });
    return sperrBoxEl;
  }
  function bauSperrKnopf(c, rowEl, bs) {
    var sb = el("button", bs + ";margin-left:6px;opacity:.72;font-size:.72rem;display:none", T("⛔ Sperren")); sb.type = "button";
    sb.title = T("Diese Kennung im ganzen Netz sperren (nur der Netzadmin)");
    sb.setAttribute("data-sbkim-sperren-knopf", "");
    istNetzadmin().then(function (ja) { if (ja) sb.style.display = ""; });
    sb.addEventListener("click", function () {
      var r = rdv();
      if (!r || typeof r.blockId !== "function") return;
      var frag = true;
      try { if (typeof global.confirm === "function") frag = global.confirm(T("Diese Kennung wirklich sperren? Sie verschwindet bei allen Apps dieses Netzes von der Karte, und ihre Fragen werden nicht mehr beantwortet. Lösen geht nur mit einer neuen Liste.")); } catch (_e) { frag = false; }
      if (!frag) return;
      r.blockId(c && c.nodeId).then(function (x) {
        var m = el("div", "flex-basis:100%;margin-top:4px;font-size:.72rem;color:#9aa7b6",
          x && x.ok ? T("✓ Gesperrt. Die Liste reist mit deiner nächsten Anmeldung im Raum.") : "✗ " + ((x && x.reason) || ""));
        m.setAttribute("data-sbkim-sperren-meldung", x && x.ok ? "ok" : "fehler");
        rowEl.appendChild(m);
        sperreZeigen();
      }, function (e) { rowEl.appendChild(el("div", "flex-basis:100%;font-size:.72rem;color:#f5c26b", "✗ " + errText(e))); });
    });
    return sb;
  }
  function bauBuergenBox() {
    buergBoxEl = el("details", "margin:0 0 10px;padding:8px 10px;border-radius:8px;" +
      "border:1px solid rgba(154,167,182,.22);background:rgba(10,16,24,.35);font-size:.74rem;line-height:1.5");
    buergBoxEl.setAttribute("data-sbkim-buergen-box", "");
    buergSummaryEl = el("summary", "cursor:pointer;color:#c7d2de", T("🤝 Empfehlungen"));
    buergBoxEl.appendChild(buergSummaryEl);
    buergAdminEl = el("div", "margin:6px 0;color:#eef2f8;word-break:break-word");
    buergBoxEl.appendChild(buergAdminEl);
    buergAblaufEl = el("div", "word-break:break-word");
    buergAblaufEl.setAttribute("data-sbkim-ablauf-liste", "");
    buergBoxEl.appendChild(buergAblaufEl);
    var nurLab = el("label", "display:flex;gap:6px;align-items:center;margin:6px 0 2px;color:#eef2f8");
    buergNurEl = el("input");
    buergNurEl.type = "checkbox";
    buergNurEl.setAttribute("data-sbkim-nur-verbuergt", "");
    buergNurEl.addEventListener("change", function () {
      var r = ensureRdv();
      if (!r || typeof r.setAnswerOnlyVouched !== "function") { buergNurEl.checked = false; return; }
      configModule();
      var x = r.setAnswerOnlyVouched(buergNurEl.checked);
      if (!x || !x.ok) { buergNurEl.checked = false; if (buergMsgEl) buergMsgEl.textContent = "✗ " + ((x && x.reason) || ""); }
    });
    nurLab.appendChild(buergNurEl); nurLab.appendChild(el("span", null, T("Nur Empfohlenen antworten")));
    buergBoxEl.appendChild(nurLab);
    buergBoxEl.appendChild(el("div", "color:#7e8b9a;font-size:.7rem;line-height:1.45;margin-bottom:6px",
      T("An: eine Frage wird nur beantwortet, wenn ihr Absender bei dir Netzadmin, eigener Kontakt oder empfohlen ist. Unsignierte Fragen bleiben dann ohne Antwort. Karten und Fragen im Raum sieht jeder weiter.")));
    buergBoxEl.appendChild(el("div", "color:#9aa7b6", T("Erhaltene Empfehlung einfügen")));
    var ein = el("textarea", "width:100%;box-sizing:border-box;margin:2px 0 6px;min-height:56px;padding:5px 8px;border-radius:8px;" +
      "border:1px solid rgba(154,167,182,.35);background:rgba(10,16,24,.6);color:#eef2f8;font:.68rem/1.35 var(--mono,monospace)");
    ein.setAttribute("data-sbkim-buergen-einfuegen", "");
    ein.spellcheck = false;
    buergBoxEl.appendChild(ein);
    var ok = el("button", idBtnCss(true), T("✓ Empfehlung übernehmen")); ok.type = "button";
    ok.setAttribute("data-sbkim-buergen-uebernehmen", "");
    ok.addEventListener("click", function () { buergenEinfuegen(ein.value).then(function (x) { if (x.ok) ein.value = ""; }); });
    buergBoxEl.appendChild(ok);
    buergMsgEl = el("div", "margin-top:4px;color:#9aa7b6;white-space:pre-wrap");
    buergMsgEl.setAttribute("data-sbkim-buergen-box-meldung", "");
    buergBoxEl.appendChild(buergMsgEl);
    buergBoxEl.appendChild(el("div", "margin-top:8px;color:#9aa7b6", T("Eigene Kontakte")));
    buergKontakteEl = el("div", "margin:2px 0 6px");
    buergKontakteEl.setAttribute("data-sbkim-kontakte", "");
    buergBoxEl.appendChild(buergKontakteEl);
    buergBoxEl.appendChild(el("div", "margin-top:6px;color:#7e8b9a;font-size:.7rem;line-height:1.45",
      T("Empfehlen heißt: „Diese Kennung kenne ich.“ Eine Empfehlung zählt bei dir nur, wenn du dem Empfehlenden schon traust (Netzadmin oder eigener Kontakt), höchstens zwei Schritte weit und höchstens 180 Tage lang. Sie kommt von selbst an, wenn beide einmal im Raum sind. Ein Widerruf trägt immer einen Grund. Fällt eine empfohlene App auf, verfällt nur ihre Empfehlung. Bei einer Frage stehen empfohlene Karten vorn; die übrigen bleiben sichtbar und werden weiter gefragt.")));
    buergBoxEl.addEventListener("toggle", function () { if (buergBoxEl.open) { configModule(); buergenZeigen(); } });
    setTimeout(function () { try { configModule(); ablaufZeigen(); } catch (_e) {} }, 0);   // S5b: Hinweis auch bei geschlossenem Kasten
    return buergBoxEl;
  }

  function bauNetzBox() {
    var feldCss = "width:100%;box-sizing:border-box;margin:2px 0 6px;padding:6px 9px;border-radius:8px;" +
      "border:1px solid rgba(154,167,182,.35);background:rgba(10,16,24,.6);color:#eef2f8;font:inherit";
    netBoxEl = el("details", "margin:0 0 10px;padding:8px 10px;border-radius:8px;" +
      "border:1px solid rgba(154,167,182,.22);background:rgba(10,16,24,.35);font-size:.74rem;line-height:1.5");
    netBoxEl.setAttribute("data-sbkim-netz-box", "");
    var sum = el("summary", "cursor:pointer;color:#c7d2de", T("🔒 Netz"));
    netBoxEl.appendChild(sum);
    netLageEl = el("div", "margin:6px 0;color:#eef2f8");
    netLageEl.setAttribute("data-sbkim-netz-lage", "");
    netBoxEl.appendChild(netLageEl);
    netJoinEl = el("div", "display:none;margin:4px 0 8px;padding:7px 10px;border-radius:8px;border:1px solid " + accent() + ";background:rgba(110,231,211,.10)");
    netJoinEl.setAttribute("data-sbkim-netz-beitritt", "");
    netBoxEl.appendChild(netJoinEl);
    netBoxEl.appendChild(el("div", "color:#9aa7b6", T("Name")));
    netNameEl = el("input", feldCss);
    netNameEl.setAttribute("data-sbkim-netz-name", "");
    netNameEl.maxLength = 60;
    netBoxEl.appendChild(netNameEl);
    netBoxEl.appendChild(el("div", "color:#9aa7b6", T("Relais (wss://…)")));
    netRelayEl = el("input", feldCss);
    netRelayEl.setAttribute("data-sbkim-netz-relais", "");
    netRelayEl.setAttribute("placeholder", "wss://…");
    netBoxEl.appendChild(netRelayEl);
    netBoxEl.appendChild(el("div", "color:#9aa7b6", T("Netz-Code")));
    netCodeEl = el("input", feldCss);
    netCodeEl.setAttribute("data-sbkim-netz-code", "");
    netCodeEl.setAttribute("autocomplete", "off");
    netCodeEl.spellcheck = false;
    netBoxEl.appendChild(netCodeEl);
    netBoxEl.appendChild(el("div", "color:#9aa7b6", T("Netzadmin (Kennung, optional)")));
    netAdminEl = el("input", feldCss);
    netAdminEl.setAttribute("data-sbkim-netz-admin", "");
    netAdminEl.setAttribute("autocomplete", "off");
    netAdminEl.spellcheck = false;
    netAdminEl.maxLength = 128;
    netBoxEl.appendChild(netAdminEl);
    var zeile = el("div", "display:flex;gap:6px;flex-wrap:wrap");
    var neuBtn = el("button", idBtnCss(false), T("🎲 Code erzeugen"));
    neuBtn.type = "button";
    neuBtn.setAttribute("data-sbkim-netz-neu", "");
    var okBtn = el("button", idBtnCss(true), T("✓ Übernehmen"));
    okBtn.type = "button";
    okBtn.setAttribute("data-sbkim-netz-ok", "");
    var linkBtn = el("button", idBtnCss(false), T("🔗 Link kopieren"));
    linkBtn.type = "button";
    linkBtn.setAttribute("data-sbkim-netz-link", "");
    var wegBtn = el("button", idBtnCss(false), T("🌐 Zurück ins öffentliche Netz"));
    wegBtn.type = "button";
    wegBtn.setAttribute("data-sbkim-netz-weg", "");
    neuBtn.addEventListener("click", function () {
      var r = ensureRdv();
      if (r && typeof r.newNetCode === "function") { netCodeEl.value = r.newNetCode(); netzMeldung(T("Neuer Code erzeugt — erst mit „Übernehmen“ gilt er.")); }
    });
    okBtn.addEventListener("click", function () { netzUebernehmen(netzAusFeldern()); });
    linkBtn.addEventListener("click", function () { netzLinkZeigen(); });
    wegBtn.addEventListener("click", function () { netzZurueck(); });
    zeile.appendChild(neuBtn); zeile.appendChild(okBtn); zeile.appendChild(linkBtn); zeile.appendChild(wegBtn);
    netBoxEl.appendChild(zeile);
    netLinkEl = el("input", feldCss + ";display:none;margin-top:6px"); netLinkEl.readOnly = true;
    netLinkEl.setAttribute("data-sbkim-netz-linkfeld", "");
    netBoxEl.appendChild(netLinkEl);
    netMsgEl = el("div", "margin-top:4px;color:#9aa7b6;white-space:pre-wrap");
    netMsgEl.setAttribute("data-sbkim-netz-meldung", "");
    netBoxEl.appendChild(netMsgEl);
    netBoxEl.appendChild(el("div", "margin-top:6px;color:#7e8b9a;font-size:.7rem;line-height:1.45",
      T("Im eigenen Netz sehen sich nur Apps mit demselben Code; Karten, Fragen und Antworten sind verschlüsselt. Ein neues Tool tritt bei, indem es den Link öffnet. Der Code bleibt auf dem Gerät und geht nie an einen Server.")));
    return netBoxEl;
  }

  // Beim Laden: Link? → fragen. Gespeichert? → anwenden, im eigenen Netz verbinden.
  function netzStart() {
    if (netGestartet) return;
    netGestartet = true;
    var r = rdv();
    if (!r || typeof r.readNetwork !== "function") { netzZeigen(); return; }
    configModule();
    var ausLink = null;
    try { ausLink = netzAusLink(String(global.location.hash || "")); } catch (_e) {}
    try { if (String(global.location.hash || "").indexOf(NETZ_LINK_MARKE) === 0) netzAdressePutzen(); } catch (_e) {}
    var st = r.readNetwork();
    if (st.present && st.ok) netzFelderFuellen(st.setting);
    var weiter;
    if (!st.present) weiter = Promise.resolve(null);
    else if (!st.ok) {
      netGrund = st.reason;
      // Riegel: eine kaputte Einstellung wird NICHT zu „öffentlich".
      weiter = r.applyNetwork(st.value || {}).then(function () { return null; });
    } else {
      weiter = r.applyNetwork(st.setting).then(function (res) {
        if (res.ok && st.setting.auto) onConnect({ auto: true });
        return res;
      });
    }
    weiter.then(function () {
      netzZeigen();
      if (ausLink) netzBeitrittFragen(ausLink);
    }, function () { netzZeigen(); });
  }

  function mount() {
    if (mounted) return;
    var d = doc();
    if (!d || !d.body) return;
    var ac = accent();
    var bs = "padding:7px 12px;border-radius:8px;border:1px solid " + ac + ";" +
      "background:rgba(110,231,211,.12);color:#eef2f8;cursor:pointer;font:inherit";
    var bsGhost = "padding:7px 12px;border-radius:8px;border:1px solid var(--line,#2a3340);" +
      "background:transparent;color:#eef2f8;cursor:pointer;font:inherit";

    btnEl = el("button", "position:fixed;" + cornerCss(cfg.corner, false) + ";z-index:2147483600;" +
      "font:600 .8rem var(--mono,system-ui,sans-serif);padding:8px 12px;border-radius:10px;" +
      // LESBARKEIT (Lighthouse-Runde 2026-08-03, gemessen an BookLedgerPro):
      // Die Schrift stand auf der Akzentfarbe der App. Das geht gut, solange die
      // App einen HELLEN Akzent auf dunklem Grund hat (Sage: #6ee7d3, Minze).
      // BookLedgerPro hat aber ein dunkles Petrol (#0f766e) — dunkle Schrift auf
      // dunklem Grund, gemessen 1,35:1 statt der geforderten 4,5:1. Praktisch
      // unlesbar, und es faellt nur niemandem auf, weil man ahnt, was da steht.
      //
      // Der Knopf uebernimmt jetzt dieselbe Schriftfarbe wie das Panel, das er
      // oeffnet (#eef2f8) — dort stand sie von Anfang an. Der Akzent bleibt als
      // Rahmen erhalten, die App bleibt also erkennbar; nur die Schrift ist nicht
      // mehr von einer Farbe abhaengig, die die App fuer HELLE Flaechen gewaehlt
      // hat. Wer den Knopf bewusst anders faerben will, setzt weiterhin
      // `cfg.accent` — das faerbt den Rahmen.
      "border:1px solid " + ac + ";background:rgba(10,12,20,.7);color:#eef2f8;cursor:pointer;" +
      "backdrop-filter:blur(6px);box-shadow:0 4px 14px rgba(0,0,0,.35)", RDV_BUBBLE_BASE);
    btnEl.type = "button";
    btnEl.id = "sbkim-rdv-btn";
    btnEl.title = T("Mit dem Knotennetz verbinden");
    // Nur die unteren Ecken koennen mit der Lampen-Leiste kollidieren.
    if (cfg.corner !== "tl" && cfg.corner !== "tr") btnEl.setAttribute("data-ecke-unten", "1");
    stilEinhaengen();

    panelEl = el("div", "position:fixed;" + cornerCss(cfg.corner, true) + ";z-index:2147483600;" +
      "width:min(420px,92vw);display:none;max-height:80vh;overflow-y:auto;-webkit-overflow-scrolling:touch;" +
      "background:rgba(10,12,20,.94);border:1px solid " + ac + ";border-radius:12px;padding:14px;" +
      "color:#eef2f8;font:.82rem/1.5 var(--sans,system-ui,sans-serif);backdrop-filter:blur(10px);" +
      "box-shadow:0 12px 34px rgba(0,0,0,.5)");
    panelEl.id = "sbkim-rdv-panel";

    var head = el("div", "display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:6px;cursor:move");
    head.title = T("Ziehen zum Verschieben");
    head.appendChild(el("strong", "color:" + ac, T("🌐 Mit dem Knotennetz verbinden")));
    var headBtns = el("div", "display:flex;align-items:center;gap:2px");
    var tipBtn = el("button", "background:none;border:none;color:#9aa7b6;font-size:1rem;cursor:pointer;padding:0 5px", "💬");
    tipBtn.type = "button";
    function refreshTipBtn() {
      var on = tipsEnabled();
      tipBtn.style.opacity = on ? "1" : ".38";
      tipBtn.setAttribute("data-sbtip", on ? "Tipps ausschalten" : "Tipps einschalten");
    }
    tipBtn.title = tipsEnabled() ? T("Tipps ausschalten") : T("Tipps einschalten");  // adoptTips verdrahtet den Hover
    tipBtn.style.opacity = tipsEnabled() ? "1" : ".38";
    tipBtn.addEventListener("click", function () {
      setTipsOff(tipsEnabled());   // an → aus, aus → an
      refreshTipBtn();
      hideTip();
    });
    headBtns.appendChild(tipBtn);
    /*
     * ⚠ EIN LOESEN OHNE RUECKWEG WAERE EINE FALLE. Wer den Knopf einmal
     * gezogen hat, kaeme sonst nie wieder in die Leiste zurueck — die Lage
     * liegt im Speicher, und ein Nutzer weiss nicht, dass er ihn dort loeschen
     * muesste. Derselbe Grund, aus dem das ✕ rueckgaengig zu machen sein muss.
     *
     * Der Knopf steht nur da, wenn die Seite ueberhaupt einen Platz anbietet
     * UND der Knopf gerade frei fliegt. Sonst waere er ein toter Knopf.
     */
    var dockBtn = el("button", "background:none;border:none;color:#9aa7b6;font-size:1rem;cursor:pointer;padding:0 5px", "⤺");
    dockBtn.type = "button";
    dockBtn.title = T("Zurück an den festen Platz in der Leiste");
    dockBtn.setAttribute("data-sbkim-andocken", "");
    dockBtn.addEventListener("click", function () {
      try { global.localStorage.removeItem(POS_KEY); } catch (_e) {}
      close();
      /* Die Ecken-Vorgabe zurueckholen, falls die Seite doch keinen Platz hat
         — sonst stuende der Knopf danach ohne jede Lage da. */
      if (!andocken() && btnEl) {
        btnEl.style.position = "fixed";
        btnEl.style.cssText += ";" + cornerCss(cfg.corner, false);
        if (cfg.corner !== "tl" && cfg.corner !== "tr") btnEl.setAttribute("data-ecke-unten", "1");
      }
      dockSichtbar();
    });
    headBtns.appendChild(dockBtn);
    /* Eine Stelle entscheidet, ob er dasteht — zwei liefen auseinander. */
    dockSichtbar = function () {
      try { dockBtn.hidden = !(findeAnker() && !angedockt); } catch (_e) {}
    };
    dockSichtbar();

    var minBtn = el("button", "background:none;border:none;color:#9aa7b6;font-size:1.4rem;line-height:.6;cursor:pointer;padding:0 6px", "–");
    minBtn.type = "button";
    minBtn.title = T("Zur Pille minimieren");
    headBtns.appendChild(minBtn);
    var closeBtn = el("button", "background:none;border:none;color:#9aa7b6;font-size:1.1rem;cursor:pointer", "✕");
    closeBtn.type = "button";
    closeBtn.title = T("Ausblenden (kommt beim Neuladen zurück)");
    headBtns.appendChild(closeBtn);
    head.appendChild(headBtns);
    panelEl.appendChild(head);

    // Empfänger-Hinweis-Zeile (eingehender Handshake) — unter der Kopfzeile,
    // getrennt von outEl, damit sie nie Such-/Raum-Ausgaben überschreibt.
    incomingEl = el("div", "display:none;margin:2px 0 8px;padding:7px 10px;border-radius:8px;" +
      "border:1px solid " + ac + ";background:rgba(110,231,211,.14);color:#eef2f8;" +
      "font-size:.76rem;white-space:pre-wrap;word-break:break-word");
    incomingEl.id = "sbkim-rdv-incoming";
    panelEl.appendChild(incomingEl);
    renderIncoming();   // falls schon vor mount ein Handshake ankam

    panelEl.appendChild(el("p", "margin:0 0 10px;color:#9aa7b6",
      T("Triff andere SBKIM-Knoten im gemeinsamen Raum — server-los, direkt aus deinem Browser. Du kannst dieses Fenster schließen und normal weiterarbeiten; nur die App-Seite selbst offen lassen, damit du erreichbar bleibst.")));

    // Stufe 0a — zwei ehrliche Status-Zeilen: „Meine Kennung" (aus Modul 02
    // getOwnSpore) und „Speicher dauerhaft" (aus Modul 01 _meta.storagePersisted).
    // Beide Werte existieren längst im Code; hier werden sie nur sichtbar, damit
    // Klaus messen kann, ob die Kennung eine Sitzung überlebt. REINE Anzeige,
    // konsequent fail-soft: fehlt ein Wert, steht „unbekannt"/„noch keine" da —
    // nie ein Fehler, nie ein toter Knopf (Fremdnutzer-/Marktplatz-Brille).
    var statusBox = el("div", "margin:0 0 10px;padding:8px 10px;border-radius:8px;" +
      "border:1px solid rgba(154,167,182,.22);background:rgba(10,16,24,.35);font-size:.74rem;line-height:1.5");
    var idRow = el("div", "color:#9aa7b6;margin-bottom:2px");
    idRow.appendChild(el("span", "color:#c7d2de", T("Meine Kennung: ")));
    idValEl = el("span", "font:.68rem/1.3 var(--mono,monospace);color:#cfe0ff;word-break:break-all", "…");
    idValEl.id = "sbkim-rdv-myid";
    idRow.appendChild(idValEl);
    statusBox.appendChild(idRow);
    var persistRow = el("div", "color:#9aa7b6");
    persistRow.appendChild(el("span", "color:#c7d2de", T("Speicher dauerhaft: ")));
    persistValEl = el("span", "color:#cfe0ff", "…");
    persistValEl.id = "sbkim-rdv-persist";
    persistRow.appendChild(persistValEl);
    statusBox.appendChild(persistRow);
    persistHintEl = el("div", "display:none;margin-top:3px;color:#e6b980;font-size:.7rem;line-height:1.45");
    statusBox.appendChild(persistHintEl);
    panelEl.appendChild(statusBox);
    refreshStatus();

    // Stufe 0b — „🪪 Kennung sichern". Drei Knöpfe (Sicherung anlegen /
    // einspielen / Fächer aufräumen), ein ehrlicher Hinweis darüber und die
    // ehrliche Grenze darunter. Alles nutzer-ausgelöst; nichts läuft von selbst.
    idBoxEl = el("div", "margin:0 0 10px;padding:8px 10px;border-radius:8px;" +
      "border:1px solid rgba(154,167,182,.22);background:rgba(10,16,24,.35);font-size:.74rem;line-height:1.5");
    idBoxEl.id = "sbkim-rdv-idbox";
    idBoxEl.appendChild(el("div", "color:#c7d2de;margin-bottom:4px", T("🪪 Kennung sichern")));
    idHintEl = el("div", "color:#9aa7b6;font-size:.72rem;line-height:1.45;white-space:pre-wrap", "…");
    idHintEl.id = "sbkim-rdv-idhint";
    idBoxEl.appendChild(idHintEl);
    var idRow2 = el("div", "display:flex;gap:6px;flex-wrap:wrap;margin-top:6px");
    var backupBtn = el("button", idBtnCss(false), T("💾 Sicherung anlegen")); backupBtn.type = "button";
    backupBtn.title = T("Kennung in eine verschlüsselte Datei sichern");
    var restoreBtn = el("button", idBtnCss(false), T("📥 Sicherung einspielen")); restoreBtn.type = "button";
    restoreBtn.title = T("Kennung aus einer Sicherungs-Datei zurückholen");
    // Eigenes Symbol (🗂) + eindeutiger Name — NICHT 🧹 wie der Alt-Speicher-Knopf
    // weiter unten. Klaus' Befund 2026-07-30: zwei Knöpfe, die beide „🧹 aufräumen"
    // heißen, aber Verschiedenes tun, sind eine Doppelung im Kopf des Nutzers,
    // auch wenn sie es im Code nicht sind. Zusätzlich: dieser Knopf erscheint nur,
    // wenn es wirklich mehr als ein Fach gibt — im Normalfall steht er gar nicht da.
    var slotsBtn = el("button", idBtnCss(false) + ";display:none", T("🗂 Mehrfach-Kennungen aufräumen")); slotsBtn.type = "button";
    slotsBtn.title = T("Alte Identitäts-Fächer entfernen, aktives behalten");
    slotsBtnEl = slotsBtn;
    backupBtn.addEventListener("click", function () { openBackupForm(); });
    restoreBtn.addEventListener("click", function () { openImportForm(); });
    slotsBtn.addEventListener("click", function () { openCleanupForm(); });
    idRow2.appendChild(backupBtn); idRow2.appendChild(restoreBtn); idRow2.appendChild(slotsBtn);
    idBoxEl.appendChild(idRow2);
    idFormEl = el("div", "display:none;margin-top:8px;padding-top:8px;border-top:1px solid rgba(154,167,182,.18)");
    idFormEl.id = "sbkim-rdv-idform";
    idBoxEl.appendChild(idFormEl);
    // Die ehrliche Grenze — sie gehört sichtbar in die Oberfläche, nicht nur
    // in die Doku: verhindern kann man eine Räumung nicht.
    idBoxEl.appendChild(el("div", "margin-top:6px;color:#7e8b9a;font-size:.7rem;line-height:1.45",
      T("Eine Räumung durch den Browser lässt sich nicht verhindern — nur unwahrscheinlicher machen (App auf den Startbildschirm legen) und der Verlust reparierbar halten (Sicherung).")));
    werkstattRowEl = el("div", "display:none;margin-top:7px;padding-top:7px;border-top:1px solid rgba(154,167,182,.14)");
    werkstattRowEl.id = "sbkim-rdv-werkstatt";
    idBoxEl.appendChild(werkstattRowEl);
    renderWerkstattRow(werkstattRowEl);
    panelEl.appendChild(idBoxEl);
    refreshIdentityBox();
    startIdentityWatch();   // Kennung anderswo entstanden (Siegel) → Anzeige zieht nach
    panelEl.appendChild(bauNetzBox());
    netzZeigen();
    panelEl.appendChild(bauBuergenBox());
    panelEl.appendChild(bauSperrBox());

    // A15 — Zwei-Stufen-Hinweis (ehrliche Kosten-Benennung, reine Anzeige):
    // „nur stöbern" ist anonym (kein Modell/keine Identität, man wird nicht
    // gefunden); „voll mitmachen" legt einmal eine lokale Identität an und macht
    // fragen/verbinden möglich. Der Übergang ist sanft (siehe onAsk/onAnswerFetch).
    var stageNote = el("div", "margin:0 0 10px;padding:8px 10px;border-radius:8px;" +
      "border:1px solid rgba(154,167,182,.22);background:rgba(10,16,24,.35);color:#9aa7b6;font-size:.74rem;line-height:1.5");
    stageNote.innerHTML =
      T("<b style=\"color:#c7d2de\">🔎 Nur stöbern</b> — anonym umsehen, wer im Raum ist. Kein Download, keine Identität, du wirst selbst nicht gefunden. (Knopf „👥 Wer ist im Raum?“)<br>") +
      T("<b style=\"color:#c7d2de\">🌐 Voll mitmachen</b> — einmal eine eigene Identität anlegen (bleibt in deinem Browser). Erst dann bist du auffindbar und kannst fragen &amp; dich verbinden. (Knopf „🌐 Mit dem Knotennetz verbinden“)");
    panelEl.appendChild(stageNote);

    var row = el("div", "display:flex;gap:8px;flex-wrap:wrap");
    var connectBtn = el("button", bs, T("🌐 Mit dem Knotennetz verbinden")); connectBtn.type = "button";
    var discoverBtn = el("button", bsGhost, T("👥 Wer ist im Raum?")); discoverBtn.type = "button";
    var announceBtn = el("button", bsGhost, T("🙋 Nur neu anmelden")); announceBtn.type = "button";
    mailBtn = el("button", bsGhost, T("📬 Antworten abholen")); mailBtn.type = "button";
    mailBtn.title = T("Antworten abholen");
    reAskBtn = el("button", bsGhost + ";font-size:.74rem", T("🔁 offene nochmal fragen")); reAskBtn.type = "button";
    reAskBtn.title = T("Offene Fragen neu stellen");
    clearMailBtn = el("button", bsGhost + ";font-size:.74rem", T("🗑 leeren")); clearMailBtn.type = "button";
    clearMailBtn.title = T("Briefkasten leeren");
    row.appendChild(connectBtn); row.appendChild(discoverBtn); row.appendChild(announceBtn); row.appendChild(mailBtn);
    row.appendChild(reAskBtn); row.appendChild(clearMailBtn);
    panelEl.appendChild(row);

    // „🧬 nur verwandte" — REINE Anzeige: filtert die Karten-Liste auf echte
    // Verwandte (zentrierter Score, Modul 04 via Modul 23). Gatet NICHTS, der
    // 0.80-Andock-Riegel bleibt unberührt. Default aus.
    var filterRow = el("div", "margin-top:8px");
    relOnlyBtn = el("button", bsGhost + ";font-size:.74rem;padding:5px 10px", T("🧬 nur verwandte: aus"));
    relOnlyBtn.type = "button";
    relOnlyBtn.title = T("Nur verwandte Knoten zeigen");
    filterRow.appendChild(relOnlyBtn);

    /* ── Weg zur Mycel-Karte (Klaus 2026-08-16) ────────────────────────────
     * Klaus: „Kannst du bei den restlichen Apps die Mycel-Karte hinzufügen?"
     *
     * Hierher und nicht irgendwohin: wer dieses Fenster offen hat, denkt
     * gerade über das Netz nach. Die Karte zeigt dasselbe Netz von außen —
     * wer im Raum ist, wer wen fragt, was gerade läuft. Sie hört nur zu und
     * erfindet keinen Verkehr.
     *
     * ZWEI FORMEN WURDEN VORHER VERWORFEN, beide aus einem gemessenen Grund:
     *
     *   eingebettet   Die Karte hält Verbindungen offen und zeichnet dauernd.
     *                 In jeder App kostete das genau die Messwerte, die im
     *                 Marktplatz öffentlich neben der App stehen.
     *   schwebend     Eine Pille unten am Rand. Am ersten Einbau (Kimboard)
     *                 lag sie auf der Lampen-Leiste; nach dem Ausweichen auf
     *                 dem nächsten Knopf. Diese Apps haben alle einen vollen
     *                 unteren Rand, und zwölf davon kann niemand einzeln
     *                 ansehen. Hase und Igel.
     *
     * Im Fluss dieses Fensters kollidiert nichts, kostet nichts und steht
     * beim Thema. Ein Link, kein Fenster im Fenster. */
    var karteLink = el("a", "margin-left:8px;font-size:.74rem;color:#9ff7df;" +
      "text-decoration:none;border-bottom:1px dotted currentColor", "🍄 Mycel-Karte ansehen ↗");
    karteLink.href = "https://lausiklauskn-png.github.io/mycel-karte/";
    karteLink.target = "_blank";
    karteLink.rel = "noopener noreferrer";
    karteLink.title = T("Die lebende Karte des Netzes — zeigt in einem neuen Tab, wer gerade im Raum ist und was läuft");
    filterRow.appendChild(karteLink);

    panelEl.appendChild(filterRow);

    // Modus B — „🧹 Aufräumen & neu anmelden" (Identitäts-Hygiene, zerstörend,
    // dezent gestrichelt). Löscht NUR den geteilten Alt-Topf `sbkim` dieser
    // Origin, behält die eigene Schublade + stabile Identität; erst mit dem
    // Notfall gibt es eine ganz neue Identität.
    var repairRow = el("div", "margin-top:8px");
    var repairBtn = el("button", "padding:6px 11px;border-radius:8px;border:1px dashed var(--line,#5a4a3a);" +
      "background:transparent;color:#e6b980;cursor:pointer;font:inherit;font-size:.74rem",
      T("🧹 Alt-Speicher aufräumen & neu anmelden")); repairBtn.type = "button";
    repairBtn.title = T("Den geteilten Alt-Speicher dieser Adresse leeren und neu im Raum anmelden — die eigene Kennung bleibt");
    repairBtn.addEventListener("click", function () { onRepair(); });
    repairRow.appendChild(repairBtn);
    panelEl.appendChild(repairRow);

    // Bau 23.B — Cross-Knoten-Frage: EIN Frage-Feld + „Antworten"-Schalter.
    // Fragen ist nutzer-ausgelöst (❓-Knopf je Karte nutzt dieses Feld);
    // Antworten ist das Antwortrecht (Default AUS, bewusster Schalter).
    var askRow = el("div", "margin-top:8px;display:flex;gap:8px;flex-wrap:wrap;align-items:center");
    askInputEl = el("input", "flex:1;min-width:150px;padding:6px 9px;border-radius:8px;border:1px solid rgba(154,167,182,.35);" +
      "background:rgba(10,16,24,.6);color:#e8eef6;font-size:.78rem");
    askInputEl.id = "sbkim-rdv-q";
    askInputEl.type = "text";
    askInputEl.placeholder = T("Frage nach Bedeutung, z.B. kuchen …");
    // 🎤 Spracheingabe (Modul 21). Fremdnutzer-sicher: ohne Modul 21 bleibt das
    // Textfeld voll nutzbar (der Knopf gibt dann nur eine ehrliche Notiz).
    voiceBtnEl = el("button", bsGhost + ";font-size:.9rem;padding:5px 8px", "🎤");
    voiceBtnEl.type = "button";
    voiceBtnEl.title = T("Frage einsprechen");
    voiceLangEl = buildVoiceLangPicker();
    answerBtn = el("button", bsGhost + ";font-size:.74rem;padding:5px 10px", T("💬 Antworten: aus"));
    answerBtn.type = "button";
    answerBtn.title = T("Anderen Knoten antworten");
    // A11 — Primär-Knopf „🔎 Antwort holen": rankt alle Raum-Knoten nach Passung
    // zur getippten Frage und fragt den bestpassenden AUTOMATISCH (Klaus: „ich
    // weiß nicht, wer von hundert am besten passt"). Solide Akzent-Optik, direkt
    // neben dem Frage-Feld. Reine Auswahl/Anzeige — der 0.80-Andock-Riegel bleibt
    // unberührt; das per-Karte „❓ gezielt fragen" bleibt als manueller Override.
    answerFetchBtn = el("button", "padding:6px 12px;border-radius:8px;border:1px solid " + accent() + ";" +
      "background:" + accent() + ";color:#0a1018;cursor:pointer;font:inherit;font-size:.78rem;font-weight:600", T("🔎 Antwort holen"));
    answerFetchBtn.type = "button";
    answerFetchBtn.title = T("Beste Antwort automatisch holen");
    askRow.appendChild(askInputEl);
    askRow.appendChild(answerFetchBtn);
    askRow.appendChild(voiceBtnEl);
    if (voiceLangEl) askRow.appendChild(voiceLangEl);
    askRow.appendChild(answerBtn);
    panelEl.appendChild(askRow);
    voiceBtnEl.addEventListener("click", function () { onVoiceClick(); });
    answerFetchBtn.addEventListener("click", function () { onAutoAsk(); });

    // KI-Richter-Zeile (A4/B3, opt-in). Fremdnutzer-Perspektive: ohne
    // Schlüssel läuft alles gratis weiter (roher Cosinus); mit Schlüssel
    // beurteilt der KI-Richter nach BEDEUTUNG. Klar benannt, was passiert:
    // kostet (eigener Schlüssel), Schlüssel bleibt NUR im Browser, und die
    // Frage und Antwort-TITEL gehen verdeckt an den gewählten KI-Anbieter (Bau 04.K).
    var kiRow = el("div", "margin-top:6px;display:flex;gap:8px;flex-wrap:wrap;align-items:center");
    kiToggleEl = el("button", bsGhost + ";font-size:.72rem;padding:4px 9px", T("🧠 KI-Richter: aus"));
    kiToggleEl.type = "button";
    kiToggleEl.title = T("KI bewertet die Antworten (eigener Schlüssel)");
    kiProvSelEl = doc().createElement("select");
    kiProvSelEl.style.cssText = "display:none;font-size:.72rem;padding:4px 6px;border-radius:8px;border:1px solid rgba(154,167,182,.35);background:rgba(10,16,24,.6);color:#e8eef6";
    kiProvSelEl.title = T("KI-Anbieter wählen");
    kiKeyEl = el("input", "display:none;flex:1;min-width:120px;padding:4px 8px;border-radius:8px;border:1px solid rgba(154,167,182,.35);background:rgba(10,16,24,.6);color:#e8eef6;font-size:.72rem");
    kiKeyEl.type = "password";
    kiKeyEl.autocomplete = "off";
    kiKeyEl.placeholder = T("dein KI-Schlüssel — bleibt nur im Browser");
    // „🔑 Schlüssel holen ↗" — Direktlink zur Schlüsselseite des gewählten
    // Anbieters. Sichtbar nur, wenn KI-Richter an ist UND noch KEIN Schlüssel
    // eingegeben wurde (dann braucht man ihn ja gerade). Neuer Tab, fail-soft.
    kiKeyLinkEl = doc().createElement("a");
    // Eine Adresse MUSS schon hier stehen (Lighthouse „crawlable-anchors",
    // 2026-08-01): `kiProvider` ist beim Bauen noch leer, das Element wäre sonst
    // bis zum ersten `updateKiKeyLink()` ein Link ins Nichts — für Suchmaschinen
    // und für Vorlesewerkzeuge. Der erste bekannte Anbieter ist der Platzhalter;
    // sobald ein Anbieter gewählt ist, überschreibt `updateKiKeyLink()` ihn.
    // Die SICHTBARKEIT bleibt unberührt an der echten Kenntnis hängen
    // (unbekannter Anbieter → kein Link, fail-soft) — hier wird nur verhindert,
    // dass ein verborgenes <a> ohne Ziel im Dokument steht.
    kiKeyLinkEl.href = KI_KEY_URLS[kiProvider] || KI_KEY_URLS[Object.keys(KI_KEY_URLS)[0]] || "";
    kiKeyLinkEl.textContent = T("🔑 Schlüssel holen ↗");
    kiKeyLinkEl.target = "_blank"; kiKeyLinkEl.rel = "noopener noreferrer";
    kiKeyLinkEl.title = T("Schlüssel beim Anbieter holen");
    kiKeyLinkEl.style.cssText = "display:none;font-size:.72rem;padding:4px 8px;border-radius:8px;border:1px solid rgba(154,167,182,.35);color:#9fd2ff;text-decoration:none;white-space:nowrap";
    // 🔒 im Tresor merken / 🔓 entsperren (Modul 20 Safe). Nur sichtbar, wenn
    // der Safe geladen ist (fail-soft für Forker ohne Modul 20). Sicher: der
    // Schlüssel wird verschlüsselt abgelegt (PBKDF2+AES-GCM), nie im Klartext.
    kiSaveBtnEl = el("button", bsGhost + ";font-size:.72rem;padding:4px 8px", T("🔒 im Tresor merken"));
    kiSaveBtnEl.type = "button";
    kiSaveBtnEl.title = T("Schlüssel sicher merken");
    kiSaveBtnEl.style.display = "none";
    kiUnlockBtnEl = el("button", bsGhost + ";font-size:.72rem;padding:4px 8px", T("🔓 Tresor entsperren"));
    kiUnlockBtnEl.type = "button";
    kiUnlockBtnEl.title = T("Gemerkten Schlüssel holen");
    kiUnlockBtnEl.style.display = "none";
    kiRow.appendChild(kiToggleEl);
    kiSperrEl = el("span", "display:none;font-size:.68rem;color:#9aa7b6");
    kiRow.appendChild(kiSperrEl);
    kiRow.appendChild(kiProvSelEl);
    kiRow.appendChild(kiKeyEl);
    kiRow.appendChild(kiKeyLinkEl);
    kiRow.appendChild(kiSaveBtnEl);
    kiRow.appendChild(kiUnlockBtnEl);
    kiSaveBtnEl.addEventListener("click", function () { onKiSaveToVault(); });
    kiUnlockBtnEl.addEventListener("click", function () { onKiUnlockVault(); });
    panelEl.appendChild(kiRow);
    kiToggleEl.addEventListener("click", function () { onToggleKiRichter(); });
    updateKiSperre();
    kiProvSelEl.addEventListener("change", function () { kiProvider = kiProvSelEl.value; updateKiKeyLink(); updateKiVaultButtons(); renderAnswer(); });
    kiKeyEl.addEventListener("input", function () { kiKey = kiKeyEl.value; updateKiKeyLink(); updateKiVaultButtons(); });

    cardsEl = el("div", "margin-top:10px");
    cardsEl.id = "sbkim-rdv-cards";
    panelEl.appendChild(cardsEl);

    outEl = el("pre", "margin:10px 0 0;white-space:pre-wrap;word-break:break-word;" +
      "font:.74rem/1.5 var(--mono,monospace);color:#cfe0ff;max-height:42vh;overflow:auto");
    outEl.id = "sbkim-rdv-out";
    panelEl.appendChild(outEl);

    panelEl.appendChild(el("p", "margin:8px 0 0;color:#9aa7b6;font-size:.72rem",
      T("Es wird nur deine öffentliche Visitenkarte (Spore) im Raum gezeigt — dein privater Schlüssel bleibt in diesem Browser.")));

    d.body.appendChild(btnEl);
    d.body.appendChild(panelEl);

    // Native title-Tooltips durch den eigenen, sauber platzierten Tooltip ersetzen
    // (Klaus 2026-07-12: nativ landete er im Split-Screen halb hinter dem Panel).
    adoptTips(panelEl);
    adoptTips(btnEl);

    btnEl.addEventListener("click", function () { toggle(); });
    closeBtn.addEventListener("click", function () { closeAll(); });
    minBtn.addEventListener("click", function () { hide(); });
    connectBtn.addEventListener("click", function () { onConnect(); });
    discoverBtn.addEventListener("click", function () { onDiscover(); });
    announceBtn.addEventListener("click", function () { onAnnounce(); });
    mailBtn.addEventListener("click", function () { onMailClick(); });
    reAskBtn.addEventListener("click", function () { reAskOpen(); });
    clearMailBtn.addEventListener("click", function () { clearMail(); });
    relOnlyBtn.addEventListener("click", function () {
      relatedOnly = !relatedOnly;
      relOnlyBtn.textContent = T("🧬 nur verwandte: ") + (relatedOnly ? T("an") : T("aus"));
      renderCards(lastCards); // ohne Neu-Lesen umsortieren/filtern
    });
    answerBtn.addEventListener("click", function () { onToggleAnswering(); });

    // Flying-Widget: gemerkte Position wiederherstellen + Drag verdrahten.
    /* Die gemerkte Position IMMER klemmen, auch beim Laden (Klaus 2026-08-11).
     *
     * Vorher stand hier `applyPos(btnEl, savedPos)` ohne Klemme, und geklemmt
     * wurde nur im `resize`-Zuhoerer darunter. Beim NEULADEN feuert aber kein
     * `resize` — wer die Blase am breiten Schirm nach rechts zieht und die
     * Seite dann am Handy oder im Splitscheirm oeffnet, findet sie ausserhalb
     * des Bildes. Gemessen: bei 390 px lag sie bei x=980, also 590 px
     * jenseits des rechten Randes. Nicht zu sehen, nicht zu treffen, nicht
     * zurueckzuholen — ausser man dreht das Geraet, damit ein `resize` kommt.
     *
     * Die Klemme braucht die echte Breite des Elements. Beim Mount steht die
     * noch nicht im Layout, darum erst anhaengen, dann klemmen. */
    var savedPos = loadPos();
    var savedOben = savedPos && obenGueltig(savedPos.oben);
    /* ⚠ OBEN EINGERASTET + PLATZ ANGEBOTEN → HINEIN (Klaus 2026-10-11).
       Eine obere Lage meint „in der Leiste". Bietet die Seite inzwischen einen
       Platz an, gilt der — sonst bliebe ein frueher gemerktes Schweben ueber
       der Leiste stehen, obwohl der Knopf jetzt andocken kann. */
    if (savedOben && findeAnker()) {
      try { global.localStorage.removeItem(POS_KEY); } catch (_e) {}
      andocken();
    } else if (savedOben) {
      setzeOben(savedOben);
    } else if (savedPos) {
      var sicher = clampInts(savedPos.x, savedPos.y, btnEl);
      applyPos(btnEl, sicher);
      if (sicher.x !== savedPos.x || sicher.y !== savedPos.y) savePos(sicher.x, sicher.y);
    } else {
      /* Kein gemerkter Platz → in die Leiste, wenn die Seite eine anbietet.
         Sonst bleibt es bei der Ecke, wie bisher (fail-soft). */
      andocken();
    }
    makeDraggable(btnEl, btnEl);   // Blase direkt ziehbar
    makeDraggable(panelEl, head);  // Panel an der Kopfzeile ziehbar
    // Bei Fenster-/Splitscreen-Änderung ins Sichtfeld zurückklemmen (fail-soft).
    try {
      global.addEventListener("resize", function () {
        var p = loadPos(); if (!p) return;
        var obr = obenGueltig(p.oben);
        if (obr && !isOpen()) {
          setzeOben(obr);
          return;
        }
        var vis = isOpen() ? panelEl : btnEl;
        var c = clampInts(p.x, p.y, vis); applyPos(vis, c); savePos(c.x, c.y);
      });
    } catch (_e) { /* kein Fenster-Kontext (Test) */ }

    startIncomingWatch();   // eingehende Handshakes ab jetzt sichtbar machen
    updateMailBadge();      // A12: Zähler aus gespeichertem Briefkasten-Stand
    recheckMail();          // A12: offene Fragen still nachlesen (Badge aktualisiert sich)
    mounted = true;
  }

  // Modul 23 mit der vollen Konfig füttern (nodeName + dbSuffix + createIdentity)
  // — dbSuffix ist Pflicht, damit Modus B (repairAndReconnect) NUR den geteilten
  // Alt-Topf `sbkim` löscht und die eigene Schublade `sbkim_<suffix>` behält.
  function configModule() {
    var r = rdv();
    if (!r) return;
    var o = { nodeName: cfg.nodeName };
    if (cfg.dbSuffix) o.dbSuffix = cfg.dbSuffix;
    if (typeof cfg.createIdentity === "function") o.createIdentity = cfg.createIdentity;
    if (typeof cfg.prepareCorpus === "function") o.prepareCorpus = cfg.prepareCorpus;
    try { r.configure(o); } catch (_e) {}
  }

  function ensureRdv() {
    var r = rdv();
    if (!r) { setOut(T("Modul 23 (SbkimRendezvous) nicht geladen.")); return null; }
    configModule();
    return r;
  }

  // Modus B — „🧹 Aufräumen & neu anmelden" (zerstörend, nur hinter Nutzer-Knopf).
  function onRepair() {
    var r = ensureRdv();
    if (!r) return;
    if (typeof r.repairAndReconnect !== "function") {
      setOut(T("Aufräumen ist in dieser Version noch nicht verfügbar (Modul 23 zu alt)."));
      return;
    }
    setOut(T("🧹 Räume den geteilten Alt-Speicher dieser Adresse auf …\n"));
    startModelProgress(T("🧹 Räume auf & melde neu an …"));
    r.repairAndReconnect().then(function (res) {
      stopModelProgress(); if (outEl) outEl.textContent = T("🧹 Aufgeräumt & neu angemeldet:\n");
      refreshStatus();   // Stufe 0a: Identität kann sich geändert haben
      refreshIdentityBox();   // Stufe 0b: Fächer/Sicherungs-Hinweis frisch
      var c = res && res.cleaned;
      if (c) {
        appendOut(T("• Alt-Topf „sbkim“ gelöscht: ") + (c.dbDeleted ? "ja" : "nein") + "\n");
        appendOut("• Service-Worker abgemeldet: " + (c.swUnregistered || 0) + "\n");
        appendOut("• Caches geleert: " + (c.cachesDeleted || 0) + "\n");
      }
      if (res && res.ok) {
        if (res.created) appendOut(T("✓ Frische Identität: ") + res.nodeId + "\n");
        else appendOut(T("Identität (eigene Schublade bleibt): ") + res.nodeId + "\n");
        appendOut(imRaum(res) ? T("✓ Neu im Raum angemeldet.\n") : ohneBestaetigung());
        appendOut(ablehnungen(res));
      } else {
        appendOut("✗ " + ((res && res.reason) || "Neu-Anmelden fehlgeschlagen.") + "\n");
      }
      if (res && res.reloadHint) appendOut("\nℹ️ " + res.reloadHint);
    }).catch(function (e) { stopModelProgress(); setOut(T("✗ Aufräumen fehlgeschlagen: ") + (e && e.message ? e.message : e)); });
  }

  function onConnect(opts) {
    var r = ensureRdv();
    if (!r) return;
    // Stufe 0b Teil 3 — Schluss mit stummer Neu-Anlage. Ist die Schublade leer,
    // wird EINMAL gefragt (neu anlegen ODER Sicherung einspielen), statt wortlos
    // eine neue Kennung zu erzeugen. Ist eine Kennung da, ändert sich nichts —
    // kein zusätzlicher Klick. Lässt sich der Stand nicht lesen, läuft der alte
    // Weg unverändert weiter (ein Lese-Problem darf keine neue Hürde bauen).
    if (!(opts && opts.skipIdentityGate)) {
      readIdentityState().then(function (st) {
        if (st.known && !st.nodeId) {
          if (opts && opts.auto) show();   // Auto-Verbinden: die Frage muss zu sehen sein
          setOut(T("🪪 Bitte einmal entscheiden — siehe „Kennung sichern“ oben."));
          askBeforeCreate();
          return;
        }
        onConnect({ skipIdentityGate: true, auto: !!(opts && opts.auto) });
      });
      return;
    }
    setOut(T("→ Verbinde mit dem Netz …\n"));
    startModelProgress(T("→ Verbinde mit dem Netz …"));
    r.connectAndAnnounce({ createIdentity: cfg.createIdentity || undefined }).then(function (res) {
      stopModelProgress(); if (outEl) outEl.textContent = "";
      refreshStatus();   // Stufe 0a: Kennung kann gerade erst entstanden sein
      refreshIdentityBox();   // Stufe 0b
      if (res.ok) {
        if (res.created) appendOut(T("✓ Identität erzeugt: ") + res.nodeId + "\n");
        else appendOut(T("Identität vorhanden: ") + res.nodeId + "\n");
        appendOut(imRaum(res) ? T("✓ Du bist im Raum — deine Visitenkarte hängt, du lauschst.\n") : ohneBestaetigung());
        appendOut(ablehnungen(res));
        appendOut(T("  Dieses Fenster darfst du schließen und weiterarbeiten — nur die App-Seite offen lassen (eine ganz geschlossene Seite ist nicht erreichbar)."));
      } else {
        appendOut("✗ " + (res.reason || "Verbinden fehlgeschlagen.") +
          (cfg.createIdentity ? T("\n(Bei Netz-/Modell-Fehler: Verbindung prüfen und nochmal.)") : ""));
      }
    }).catch(function (e) { stopModelProgress(); setOut(T("✗ Verbinden fehlgeschlagen: ") + (e && e.message ? e.message : e)); });
  }

  function onAnnounce() {
    var r = ensureRdv();
    if (!r) return;
    setOut(T("→ Hefte deine Visitenkarte in den gemeinsamen Raum …\n"));
    startModelProgress(T("→ Hefte deine Visitenkarte in den gemeinsamen Raum …"));
    r.announce().then(function (res) {
      stopModelProgress(); if (outEl) outEl.textContent = "";
      refreshStatus();   // Stufe 0a
      refreshIdentityBox();   // Stufe 0b
      if (res.ok && imRaum(res)) appendOut(T("✓ Du bist im Raum (nodeId ") + res.nodeId + T("). Fenster darf zu — nur die App-Seite offen lassen."));
      else if (res.ok) appendOut(ohneBestaetigung());
      else appendOut("✗ " + (res.reason || "Anmelden fehlgeschlagen."));
      appendOut(ablehnungen(res));
    }).catch(function (e) { stopModelProgress(); setOut(T("✗ Anmelden fehlgeschlagen: ") + (e && e.message ? e.message : e)); });
  }

  function onDiscover() {
    var r = ensureRdv();
    if (!r) return;
    setOut(T("👥 Lese den gemeinsamen Raum …\n"));
    startModelProgress(T("👥 Lese den gemeinsamen Raum …"));
    r.discover().then(function (res) {
      stopModelProgress();
      if (!res.ok) { setOut(T("✗ Raum-Lesen fehlgeschlagen: ") + (res.reason || T("(unbekannt)"))); return; }
      renderCards(res.cards);
    }).catch(function (e) { stopModelProgress(); setOut(T("✗ Raum-Lesen fehlgeschlagen: ") + (e && e.message ? e.message : e)); });
  }

  // A11 — „🔎 Antwort holen": bestpassenden Knoten AUTOMATISCH wählen + fragen.
  // Klaus 2026-07-11: bei vielen Knoten kann der Nutzer nicht selbst wissen, wer
  // am besten passt. Ablauf: Frage einbetten (Modul 03, fail-soft) → Raum lesen →
  // rankCardsByQuery (Modul 23, Passung zur Frage) → Karten sortiert zeigen →
  // besten Knoten fragen, Rest als Nächstbester-Nachfass. Reine Auswahl/Anzeige;
  // der 0.80-Andock-Riegel bleibt unberührt.
  function onAutoAsk() {
    var r = ensureRdv();
    if (!r) return;
    if (typeof r.askNode !== "function") { setOut(T("Modul 23 mit Bau 23.B (askNode) nicht geladen.")); return; }
    var text = askInputEl ? String(askInputEl.value || "").trim() : "";
    if (!text) { setOut(T("🔎 Zuerst oben eine Frage eintippen, dann „🔎 Antwort holen“.")); return; }
    // Last-Schoner: laufende Suche sperrt weitere Klicks (kein Stapeln auf dem
    // einkernigen Browser-Tab); identische Frage im Cooldown nicht neu einbetten.
    if (autoAskBusy) { setOut(T("🔎 Suche läuft schon — einen Moment …")); return; }
    var nowMs = Date.now();
    if (text === lastAutoAskText && (nowMs - lastAutoAskTs) < AUTOASK_COOLDOWN_MS) {
      setOut(T("🔎 Diese Frage lief gerade — kurz warten, dann erneut.")); return;
    }
    autoAskBusy = true; lastAutoAskText = text; lastAutoAskTs = nowMs;
    if (answerFetchBtn) answerFetchBtn.disabled = true;
    function autoAskDone() { autoAskBusy = false; if (answerFetchBtn) answerFetchBtn.disabled = false; }
    // Fail-soft: älteres Modul 23 ohne A11 → wie „Wer ist im Raum?" (manuell fragen).
    var canRank = typeof r.rankCardsByQuery === "function";
    setOut(T("🔎 Suche im Raum den Knoten, der am besten zu deiner Frage passt …"));
    startModelProgress(T("🔎 Suche den passenden Knoten …"));
    var emb = embedMod();
    var qvP = (canRank && emb)
      ? Promise.resolve().then(function () { return emb.embedQuery(text); }).catch(function () { return null; })
      : Promise.resolve(null);
    qvP.then(function (qv) {
      return r.discover().then(function (res) {
        stopModelProgress();
        if (!res || !res.ok) { setOut(T("✗ Raum-Lesen fehlgeschlagen: ") + ((res && res.reason) || T("(unbekannt)"))); return; }
        var cards = Array.isArray(res.cards) ? res.cards : [];
        if (cards.length === 0) { renderCards(cards); return; }   // „niemand im Raum"-Notiz
        var ranked = canRank ? r.rankCardsByQuery(cards, qv) : cards;
        renderCards(ranked, { queryRanked: canRank && !!qv });
        var best = ranked[0];
        // Ehrliche Grenze: sehr schwache Passung benennen (aber NICHT gaten).
        if (qv && typeof best.queryFit === "number" && best.queryFit < 0.15) {
          setOut(T("🔎 Kein wirklich gut passender Knoten im Raum — ich frage trotzdem den nächstliegenden (") +
            (best.nodeName || "Knoten") + ") …");
        }
        askWithRetry(r, best, text, true, ranked.slice(1));
      });
    }).then(autoAskDone, function (e) { autoAskDone(); stopModelProgress(); setOut("✗ " + (e && e.message ? e.message : e)); });
  }

  function renderCards(cards, opts) {
    lastCards = Array.isArray(cards) ? cards : [];
    var o = opts || {};
    var queryRanked = o.queryRanked === true;   // A11: nach Frage-Passung sortiert
    if (outEl) outEl.textContent = "";
    if (!cardsEl) return;
    clear(cardsEl);
    if (lastCards.length === 0) {
      if (outEl) outEl.textContent = T("Niemand (Fremdes) im Raum. Lass den Gegenknoten zuerst „🌐 Mit dem Knotennetz verbinden“ drücken — dann hier nochmal „👥 Wer ist im Raum?“.");
      return;
    }
    var ac = accent();
    var bs = "padding:5px 10px;border-radius:8px;border:1px solid " + ac + ";" +
      "background:rgba(110,231,211,.12);color:#eef2f8;cursor:pointer;font:inherit";
    // Der „nur verwandte"-Filter (eigene Domäne) gilt für die „Wer ist im Raum?"-
    // Ansicht; bei der Frage-Rangfolge (A11) NICHT filtern, sonst versteckt er
    // womöglich genau den frage-besten Knoten.
    var shown = (relatedOnly && !queryRanked) ? lastCards.filter(function (c) { return c.isRelated === true; }) : lastCards;
    if (shown.length === 0) {
      cardsEl.appendChild(el("div", "color:#9aa7b6", T("Keiner der ") + lastCards.length +
        T(" Knoten im Raum ist (im engen Maß) verwandt. Schalte „🧬 nur verwandte“ wieder auf „aus“, um alle zu sehen.")));
      return;
    }
    var head = queryRanked
      ? ("🔎 " + shown.length + T(" Knoten nach Passung zu deiner Frage (bester zuerst):"))
      : (relatedOnly
        ? ("🧬 " + shown.length + " verwandte von " + lastCards.length + T(" im Raum:"))
        : ("👥 " + lastCards.length + T(" Knoten im Raum:")));
    cardsEl.appendChild(el("div", "color:#9ff7df;margin-bottom:6px", head));
    shown.forEach(function (c) {
      var ageTxt = c.ageSec < 60 ? "gerade eben" : (Math.floor(c.ageSec / 60) + " min");
      var rowEl = el("div", "display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:6px 0;padding:6px 8px;" +
        "border:1px solid var(--line,#2a3340);border-radius:8px");
      var info = el("span", "flex:1;min-width:150px");
      info.appendChild(el("b", null, c.nodeName || T("Knoten")));
      info.appendChild(el("br"));
      info.appendChild(el("span", "font:.66rem/1.3 var(--mono,monospace);color:#9aa7b6;word-break:break-all", c.nodeId));
      // Bau 23.R: der Name ist nicht geprüft — tragen andere Kennungen denselben
      // Namen, steht das hier (Modul 23 zeigt nur die neueste).
      if (typeof c.gleicherName === "number" && c.gleicherName > 0) {
        info.appendChild(el("br"));
        info.appendChild(el("span", "font-size:.7rem;color:#f5c26b",
          T("⚠ Derselbe Name noch ") + c.gleicherName + T("× im Raum, mit anderer Kennung — der Name ist nicht geprüft.")));
      }
      info.appendChild(el("br"));
      info.appendChild(el("span", "font-size:.7rem;color:#9aa7b6", T("angemeldet ") + ageTxt));
      // Verwandtschafts-Badge (reine Anzeige; nur wenn Modul 04 einen Score lieferte).
      if (typeof c.relatedness === "number" && isFinite(c.relatedness)) {
        info.appendChild(el("br"));
        var badgeCss = c.isRelated
          ? ("display:inline-block;margin-top:3px;padding:1px 7px;border-radius:6px;font-size:.68rem;" +
             "background:rgba(110,231,211,.18);color:" + ac)
          : ("display:inline-block;margin-top:3px;padding:1px 7px;border-radius:6px;font-size:.68rem;" +
             "background:rgba(154,167,182,.14);color:#9aa7b6");
        var badgeTxt = (c.isRelated ? "🧬 verwandt " : "· verbunden ") + c.relatedness.toFixed(2);
        var badge = el("span", badgeCss, badgeTxt);
        badge.title = T("Wie verwandt die Domäne ist");
        info.appendChild(badge);
      }
      // S2 — Bedeutung gegen den Text nachgerechnet (Modul 23 checkMeaning). Reine
      // Anzeige, fester Text; der fremde Grund geht nur über textContent (title).
      if (c.meaning && typeof c.meaning.status === "string") {
        var mStat = c.meaning.status;
        var mTxt = mStat === "passt" ? T("✓ Bedeutung passt zur Beschreibung")
          : mStat === "passt-nicht" ? T("⚠ Bedeutung passt nicht zur Beschreibung — kein Vorrang")
          : mStat === "nicht-nachpruefbar"
            ? ((c.spore && c.spore.embeddingSource === "content")
              ? T("· Bedeutung aus Inhalten, nicht nachprüfbar")
              : T("· Herkunft der Bedeutung nicht angegeben, nicht nachprüfbar"))
          : T("· Bedeutung nicht geprüft");
        var mCol = mStat === "passt" ? ac : mStat === "passt-nicht" ? "#f5c26b" : "#9aa7b6";
        info.appendChild(el("br"));
        var mBadge = el("span", "display:inline-block;margin-top:3px;font-size:.68rem;color:" + mCol, mTxt);
        mBadge.title = T("Bedeutungs-Vektor aus dem Text nachgerechnet (S2)") +
          (typeof c.meaning.score === "number" && isFinite(c.meaning.score) ? " · " + c.meaning.score.toFixed(4) : "");
        mBadge.setAttribute("data-sbkim-meaning", mStat);
        info.appendChild(mBadge);
      }
      // S5 — Bürgschaft (Modul 23 vouchTrust). Reine Anzeige; „unverbürgt" zeigt
      // nichts. Immer mit Kennung; ein Name nur aus den EIGENEN Kontakten.
      if (c.vouch && (c.vouch.status === "verbuergt" || c.vouch.status === "kontakt" || c.vouch.status === "anker")) {
        var vText;
        if (c.vouch.status === "verbuergt" && Array.isArray(c.vouch.by) && c.vouch.by.length) {
          var vonId = String(c.vouch.by[c.vouch.by.length - 1]);
          var vonName = "";
          try {
            var kList = (rdv() && typeof rdv().loadVouchContacts === "function") ? rdv().loadVouchContacts() : [];
            kList.forEach(function (k) { if (k.nodeId === vonId && k.name) vonName = k.name; });
          } catch (_e) { vonName = ""; }
          vText = T("🤝 empfohlen von ") + (vonName ? vonName + " · " : "") + vonId.slice(0, 8) + "…" +
            (c.vouch.depth > 1 ? T(" (über ") + (c.vouch.depth - 1) + T(" weiteren Schritt)") : "");
        } else {
          vText = c.vouch.status === "anker" ? T("🤝 Netzadmin") : T("🤝 eigener Kontakt");
        }
        info.appendChild(el("br"));
        var vBadge = el("span", "display:inline-block;margin-top:3px;font-size:.68rem;color:" + ac, vText);
        vBadge.title = T("Empfehlung geprüft (S5) — gatet nichts, nicht empfohlene Knoten bleiben sichtbar");
        vBadge.setAttribute("data-sbkim-vouch", c.vouch.status);
        info.appendChild(vBadge);
      }
      // A11 — Passung zur getippten Frage (nur wenn rankCardsByQuery einen Score lieferte).
      if (typeof c.queryFit === "number" && isFinite(c.queryFit)) {
        info.appendChild(el("br"));
        var qBadge = el("span", "display:inline-block;margin-top:3px;padding:1px 7px;border-radius:6px;font-size:.68rem;" +
          "background:rgba(159,210,255,.16);color:#9fd2ff", T("🔎 Frage-Passung ") + c.queryFit.toFixed(2));
        qBadge.title = T("Wie gut der Knoten zur Frage passt");
        info.appendChild(qBadge);
      }
      rowEl.appendChild(info);
      var b = el("button", bs, T("🤝 Andocken")); b.type = "button";
      b.addEventListener("click", function () { onHandshake(c); });
      rowEl.appendChild(b);
      var qb = el("button", bs + ";margin-left:6px;opacity:.72;font-size:.72rem", T("❓ gezielt fragen")); qb.type = "button";
      qb.title = T("Gezielt diesen Knoten fragen");
      qb.addEventListener("click", function () { onAsk(c); });
      rowEl.appendChild(qb);
      // S5 Teil 2 — bürgen, Kontakt merken, widerrufen (Feld klappt unter der Zeile auf).
      var vb = el("button", bs + ";margin-left:6px;opacity:.72;font-size:.72rem", T("🤝 Empfehlen")); vb.type = "button";
      vb.title = T("Diese Kennung empfehlen, als Kontakt merken oder die Empfehlung widerrufen");
      vb.setAttribute("data-sbkim-buergen-knopf", "");
      vb.addEventListener("click", function () {
        var da = rowEl.querySelector("[data-sbkim-buergen-feld]");
        if (da) { rowEl.removeChild(da); return; }
        rowEl.appendChild(bauBuergenFeld(c));
      });
      rowEl.appendChild(vb);
      rowEl.appendChild(bauSperrKnopf(c, rowEl, bs));   // S4 — nur für den Netzadmin sichtbar
      // Partner-Link (Klaus 2026-07-12): direkt die App/PWA des Knotens öffnen,
      // um selbst dort zu suchen — ohne auf die Cross-Knoten-Antwort zu warten
      // (die server-los nur kommt, wenn der andere Tab offen+wach ist). Adresse
      // aus der Spore (endpoint). Fail-soft: ohne endpoint kein Link.
      var ep = (c.spore && typeof c.spore.endpoint === "string") ? c.spore.endpoint.trim() : "";
      if (/^https?:\/\//i.test(ep)) {
        var link = el("a", bs + ";margin-left:6px;font-size:.72rem;text-decoration:none;display:inline-block", T("↗ App öffnen"));
        link.href = ep; link.target = "_blank"; link.rel = "noopener noreferrer";
        link.title = T("App des Knotens öffnen (neuer Tab)");
        rowEl.appendChild(link);
      }
      cardsEl.appendChild(rowEl);
    });
  }

  // Bau 23.B — Cross-Knoten-Frage per Knopf (nutzt das Frage-Feld oben).
  function onAsk(card) {
    var r = rdv();
    if (!r || typeof r.askNode !== "function") { setOut(T("Modul 23 mit Bau 23.B (askNode) nicht geladen.")); return; }
    var text = askInputEl ? String(askInputEl.value || "").trim() : "";
    if (!text) { if (outEl) outEl.textContent = T("❓ Zuerst oben eine Frage eintippen (z.B. kuchen), dann ❓ Fragen antippen."); return; }
    askWithRetry(r, card, text, true);
  }

  // Provider-Auswahl mit der (EU-gefilterten) Modul-04-Liste füllen. Fremd-
  // nutzer-sicher: ist Modul 04 nicht da / Liste leer, bleibt der KI-Richter
  // schlicht ohne Anbieter (Knopf tut dann nichts als eine ehrliche Notiz).
  function populateKiProviders() {
    if (!kiProvSelEl) return;
    var list = kiProviders();
    kiProvSelEl.innerHTML = "";
    list.forEach(function (p) {
      var o = doc().createElement("option");
      o.value = p.id; o.textContent = p.label || p.id;
      kiProvSelEl.appendChild(o);
    });
    if (list.length && !kiProvider) kiProvider = list[0].id;
    if (kiProvider) kiProvSelEl.value = kiProvider;
  }

  // Modul 20 (Safe) nur, wenn die Geheimnis-Ablage wirklich da ist — fail-soft.
  function safeMod() {
    var s = global.SbkimSafe;
    return (s && typeof s.putSecret === "function" && typeof s.getSecret === "function") ? s : null;
  }
  function kiSecretName() { return "ki_richter_key:" + (kiProvider || "default"); }
  // Passwort-Abfrage (Browser-prompt; in Tests stubbar). null = abgebrochen.
  function askVaultPassword(purpose) {
    if (typeof global.prompt === "function") { try { return global.prompt(purpose); } catch (e) { return null; } }
    return null;
  }
  // Optionale Merkhilfe-Abfrage (leer erlaubt = keine Merkhilfe). Getrennt
  // stubbar von askVaultPassword, damit Tests beide unterscheiden können.
  function askVaultHint(purpose) {
    if (typeof global.prompt === "function") { try { return global.prompt(purpose); } catch (e) { return null; } }
    return null;
  }
  // Ehrlicher Vergessen-Hinweis: der KI-Schlüssel ist BYOK (jeder holt seinen
  // eigenen, gratis) — Passwort vergessen ist kein Datenverlust.
  var FORGOT_HINT = T("Passwort vergessen? Kein Drama — hol dir beim Anbieter gratis einen neuen Schlüssel und leg ihn neu ab.");
  // Tresor-Knöpfe: „merken" wenn KI an + Schlüssel getippt + Safe da;
  // „entsperren" wenn KI an + KEIN Schlüssel getippt + Safe da.
  function updateKiVaultButtons() {
    var safe = safeMod();
    var canSave = kiOn && !!(kiKey && kiKey.length) && !!safe;
    var canUnlock = kiOn && !(kiKey && kiKey.length) && !!safe;
    if (kiSaveBtnEl) kiSaveBtnEl.style.display = canSave ? "" : "none";
    if (kiUnlockBtnEl) kiUnlockBtnEl.style.display = canUnlock ? "" : "none";
  }
  function onKiSaveToVault() {
    var safe = safeMod();
    if (!safe) { setVoiceHint(T("Tresor (Modul 20) nicht geladen.")); return; }
    if (!(kiKey && kiKey.length)) { setVoiceHint(T("Erst einen Schlüssel eingeben, dann merken.")); return; }
    var pw = askVaultPassword(T("Tresor-Passwort (min. 8 Zeichen) — verschlüsselt deinen KI-Schlüssel:"));
    if (!pw) return;
    // Optionale Merkhilfe (leer lassen erlaubt). NICHT das Passwort selbst
    // hier eintragen — die Merkhilfe ist unverschlüsselt lesbar.
    var hintRaw = askVaultHint(T("Merkhilfe fürs Passwort (freiwillig, leer lassen möglich) — NICHT das Passwort selbst:"));
    var opts = (hintRaw && hintRaw.trim()) ? { hint: hintRaw.trim() } : undefined;
    return Promise.resolve().then(function () { return safe.putSecret(kiSecretName(), kiKey, pw, opts); })
      .then(function () { setVoiceHint(T("🔒 Schlüssel verschlüsselt im Tresor gemerkt — beim nächsten Mal mit 🔓 entsperren. ") + FORGOT_HINT); })
      .catch(function (e) { setVoiceHint("Tresor-Fehler: " + (e && e.message ? e.message : e)); });
  }
  function onKiUnlockVault() {
    var safe = safeMod();
    if (!safe) { setVoiceHint(T("Tresor (Modul 20) nicht geladen.")); return; }
    var name = kiSecretName();
    // Erst die (unverschlüsselte) Merkhilfe holen und in die Passwort-Frage
    // einblenden, damit der Nutzer eine Erinnerungsstütze hat.
    var getHint = (typeof safe.getSecretHint === "function") ? safe.getSecretHint(name) : Promise.resolve(null);
    return Promise.resolve(getHint).catch(function () { return null; }).then(function (hint) {
      var prompt = T("Tresor-Passwort — holt deinen gemerkten KI-Schlüssel:");
      if (hint) prompt = "Merkhilfe: " + hint + "\n\n" + prompt;
      var pw = askVaultPassword(prompt);
      if (!pw) return;
      return Promise.resolve().then(function () { return safe.getSecret(name, pw); })
        .then(function (v) {
          if (v) {
            kiKey = v; if (kiKeyEl) kiKeyEl.value = v;
            updateKiKeyLink(); updateKiVaultButtons(); renderAnswer();
            setVoiceHint(T("🔓 Schlüssel aus dem Tresor geholt."));
          } else { setVoiceHint(T("Kein gemerkter Schlüssel oder falsches Passwort. ") + FORGOT_HINT); }
        })
        .catch(function (e) { setVoiceHint("Tresor-Fehler: " + (e && e.message ? e.message : e)); });
    });
  }

  // „🔑 Schlüssel holen"-Link nur zeigen, wenn KI-Richter an ist, noch KEIN
  // Schlüssel getippt ist und wir für den Anbieter eine Seite kennen.
  function updateKiKeyLink() {
    if (!kiKeyLinkEl) return;
    var url = KI_KEY_URLS[kiProvider];
    var need = kiOn && !(kiKey && kiKey.length) && !!url;
    kiKeyLinkEl.style.display = need ? "" : "none";
    if (url) kiKeyLinkEl.href = url;
  }

  // Bau 04.K: null = der Richter darf laufen. Fail-closed: ein Modul 04 ohne
  // Sperr-Abfrage verdeckt nichts und bleibt darum gesperrt.
  function kiSperre() {
    if (global.SAGE_KI_RICHTER_AUS === true) return "von dieser App abgeschaltet";
    var m = matchMod();
    if (!m) return null;   // ohne Modul 04 wird ohnehin nichts gesendet
    if (typeof m.kiRichterSperre !== "function") return "Match-Modul ohne Maske";
    return m.kiRichterSperre();
  }

  function kiSperrText(grund) {
    if (grund === "von dieser App abgeschaltet") return T("von dieser App abgeschaltet");
    if (grund === "keine Maske geladen (Modul 25)") return T("keine Maske geladen (Modul 25)");
    if (grund === "keine Namensliste für die Maske") return T("keine Namensliste für die Maske");
    if (grund === "Match-Modul ohne Maske") return T("Match-Modul ohne Maske");
    return grund;
  }

  // Schalter ausgrauen, mit kurzem Grund. Er bleibt antippbar, damit der Grund
  // gezeigt und neu geprüft werden kann (die Namensliste kann später kommen).
  function updateKiSperre() {
    var grund = kiSperre();
    if (grund && kiOn) setKiOn(false);
    if (!kiToggleEl) return grund;
    kiToggleEl.setAttribute("aria-disabled", grund ? "true" : "false");
    kiToggleEl.style.opacity = grund ? "0.45" : "1";
    kiToggleEl.title = grund ? T("Gesperrt: ") + kiSperrText(grund) : T("KI bewertet die Antworten (eigener Schlüssel)");
    if (kiSperrEl) {
      kiSperrEl.textContent = grund ? T("Gesperrt: ") + kiSperrText(grund) : "";
      kiSperrEl.style.display = grund ? "" : "none";
    }
    return grund;
  }

  function onToggleKiRichter() {
    if (!kiOn && updateKiSperre()) return;
    setKiOn(!kiOn);
    renderAnswer();   // vorhandene Antwort sofort neu beurteilen/zurückstufen
  }

  function setKiOn(an) {
    kiOn = an;
    if (kiOn) populateKiProviders();
    var show = kiOn ? "" : "none";
    if (kiProvSelEl) kiProvSelEl.style.display = show;
    if (kiKeyEl) kiKeyEl.style.display = show;
    if (kiToggleEl) kiToggleEl.textContent = T("🧠 KI-Richter: ") + (kiOn ? T("an") : T("aus"));
    updateKiKeyLink();
    updateKiVaultButtons();
  }

  // Zeigt die letzte Antwort an. Default: rohe Cosinus-Reihenfolge (gratis).
  // Ist der KI-Richter an UND ein Schlüssel gesetzt UND Modul 04 da, wird die
  // Trefferliste zusätzlich vom KI-Richter (hybridMatch) nach Bedeutung neu
  // sortiert (mit Begründung). Alles fail-soft: jeder Fehler → Cosinus bleibt.
  function renderAnswer() {
    if (!outEl || !lastAnswer) return;
    var card = lastAnswer.card, res = lastAnswer.res, text = lastAnswer.text;
    var head = T("✓ Antwort von ") + (card.nodeName || "Knoten") + " (" + Math.round((res.tookMs || 0) / 100) / 10 + " s):";
    if (!res.results || !res.results.length) {
      outEl.textContent = head + T("\n  (keine Treffer in seinem Buch — ehrlich leer)");
      return;
    }
    if (res.bestaetigt === false) head += T(" ⚠ unbestätigt (nicht unterschrieben)");
    function cosineLines() {
      var lines = [head];
      res.results.forEach(function (h, i) {
        lines.push("  " + (i + 1) + ". " + h.label + (typeof h.score === "number" ? "  (" + h.score.toFixed(2) + ")" : ""));
      });
      lines.push(T("— Bedeutungs-Suche: sein Knoten hat in SEINEM Buch nach deinem Sinn gesucht."));
      return lines.join("\n");
    }
    var m = matchMod();
    if (kiOn) updateKiSperre();   // Sperre kann seit dem Einschalten dazugekommen sein
    if (!(kiOn && kiKey && kiKey.length && m)) {
      outEl.textContent = cosineLines();
      return;
    }
    // Bau 23.R: eine unbestätigte Antwort kann von jedem stammen — sie geht nicht an die KI.
    if (res.bestaetigt === false) {
      outEl.textContent = cosineLines() + T("\n\n🧠 KI-Richter: nicht gefragt — die Antwort ist nicht unterschrieben.");
      return;
    }
    // KI-Richter-Pfad (opt-in, BYOK). Erst Cosinus zeigen + „urteilt …", dann
    // ersetzen, wenn das Urteil da ist. Race-Schutz über answerSeq.
    var seq = ++answerSeq;
    outEl.textContent = cosineLines() + T("\n\n🧠 KI-Richter beurteilt nach Bedeutung …");
    // Cross-Knoten-Antworten tragen nur TITEL (keine Inhalte, Datenschutz) — der
    // Richter (Modul 04 hybridMatch) verlangt aber pro Kandidat einen nicht-leeren
    // `text`. Also den Titel als Bedeutungs-Text durchreichen; leere überspringen.
    var candidates = res.results.map(function (h) {
      var label = (typeof h.label === "string") ? h.label : "";
      var t = (typeof h.text === "string" && h.text.length) ? h.text : label;
      return { label: label, text: t, cosine: (typeof h.score === "number") ? h.score : null };
    }).filter(function (c) { return c.label && c.text; });
    // Nichts Beurteilbares → ehrlich beim Cosinus bleiben (kein Richter-Fehler).
    if (candidates.length === 0) { outEl.textContent = cosineLines(); return; }
    var opts = { apiKey: kiKey, euOnly: !!cfg.euOnly };
    if (kiProvider) opts.provider = kiProvider;
    Promise.resolve()
      .then(function () { return m.hybridMatch(text, candidates, opts); })
      .then(function (v) {
        if (seq !== answerSeq) return;            // veraltet — neue Frage/Antwort
        if (!v || v.available === false || !Array.isArray(v.verdicts)) {
          var why = (v && v.reason) ? " (" + v.reason + ")" : "";
          outEl.textContent = cosineLines() + T("\n\n🧠 KI-Richter: kein Urteil") + why + T(" — rohe Reihenfolge bleibt.");
          return;
        }
        // Nach KI-Score absteigend sortieren (Bedeutungs-Urteil), stabil.
        var judged = v.verdicts.slice().sort(function (a, b) {
          return (Number(b.score) || 0) - (Number(a.score) || 0);
        });
        var lines = [head + "   🧠 KI-Richter (" + (v.provider || "?") + (v.region ? ", " + v.region : "") + ")"];
        judged.forEach(function (r, i) {
          var sc = (typeof r.score === "number") ? "  (" + r.score.toFixed(2) + ")" : "";
          var mark = (r.passt === false) ? " ·" : " ✓";
          lines.push("  " + (i + 1) + "." + mark + " " + (r.label != null ? r.label : "?") + sc);
          if (r.begruendung) lines.push("      – " + r.begruendung);
        });
        lines.push(T("— Beurteilt nach Bedeutung (✓ = passt). Frage und Titel gingen verdeckt an den KI-Anbieter; dein Schlüssel blieb im Browser."));
        outEl.textContent = lines.join("\n");
      })
      .catch(function (e) {
        if (seq !== answerSeq) return;
        outEl.textContent = cosineLines() + T("\n\n🧠 KI-Richter-Fehler: ") + (e && e.message ? e.message : e) + T(" — rohe Reihenfolge bleibt.");
      });
  }

  // Kurze, transiente Notiz im Ausgabe-Bereich (Spracheingabe-Status/Fehler).
  function setVoiceHint(t) { if (outEl) outEl.textContent = t; }

  /* ---- Die Sprache, in der gesprochen wird -------------------------------
   *
   * Vorher stand hier `var lang = (langs[0] || ["de-DE"])[0]` — IMMER der erste
   * Eintrag, also immer Deutsch, und niemand konnte etwas daran ändern. Dieses
   * 🎤 sitzt im „Mit dem Netz verbinden"-Feld JEDER App mit Modul 23; für alle,
   * die kein Deutsch sprechen, war es damit unbrauchbar. Klaus 2026-08-11:
   * „wenn ich in Arabisch etwas hineinspreche, muss auch Arabisch als Text
   * herauskommen."
   *
   * Die Wahl wird pro App gemerkt (`cfg.dbSuffix`), weil Geschwister-Apps auf
   * GitHub Pages denselben Origin teilen — ohne eigenen Namen stellte eine App
   * der anderen die Sprache um. */
  function voiceLangKey() { return "sbkim_rdv_miclang_" + (cfg.dbSuffix || "default"); }
  function storedVoiceLang() {
    try { return global.localStorage ? global.localStorage.getItem(voiceLangKey()) : null; }
    catch (_e) { return null; }
  }
  function rememberVoiceLang(code) {
    try { if (global.localStorage) global.localStorage.setItem(voiceLangKey(), code); } catch (_e) {}
  }
  // Ohne Modul 21 gibt es keine Liste — dann bleibt es bei Deutsch, und der
  // 🎤-Knopf sagt beim Antippen ehrlich, dass das Modul fehlt.
  function voiceLang() {
    var speech = global.SbkimSpeech;
    if (speech && typeof speech.preferredLanguage === "function") {
      return speech.preferredLanguage(voiceLangChosen || storedVoiceLang());
    }
    return voiceLangChosen || "de-DE";
  }

  /* Die Auswahl erscheint NUR, wenn Modul 21 geladen ist. Ein Wähler ohne
   * Spracheingabe wäre ein toter Knopf — schlimmer als keiner (Fremdnutzer-
   * Brille: fail-soft heißt „das Feature verschwindet still", nicht „es steht
   * da und tut nichts"). */
  function buildVoiceLangPicker() {
    var speech = global.SbkimSpeech;
    if (!speech || typeof speech.getLanguages !== "function") return null;
    var langs = speech.getLanguages();
    if (!langs || langs.length < 2) return null;
    var sel = global.document.createElement("select");
    sel.id = "sbkim-rdv-miclang";
    sel.title = T("🎤 Sprache, in der du sprichst");
    sel.setAttribute("aria-label", sel.title);
    sel.style.cssText = "padding:5px 6px;border-radius:8px;border:1px solid rgba(154,167,182,.35);" +
      "background:rgba(10,16,24,.6);color:#e8eef6;font:inherit;font-size:.72rem;max-width:9.5rem";
    for (var i = 0; i < langs.length; i++) {
      var o = global.document.createElement("option");
      o.value = langs[i][0]; o.textContent = langs[i][1];
      sel.appendChild(o);
    }
    sel.value = voiceLang();
    sel.addEventListener("change", function () {
      voiceLangChosen = sel.value;
      rememberVoiceLang(voiceLangChosen);
      applyAskDirection();
    });
    return sel;
  }

  /* Ein Feld, in das arabisch gesprochen wird, muss von rechts lesen.
   * `dir="auto"` lässt den Browser am INHALT entscheiden — richtiger als ein
   * festes `dir`, das lügt, sobald jemand die Sprache wechselt oder deutsch
   * dazwischentippt. */
  function applyAskDirection() {
    if (!askInputEl) return;
    try {
      askInputEl.setAttribute("dir", "auto");
      askInputEl.setAttribute("lang", String(voiceLang()).split("-")[0]);
    } catch (_e) {}
  }

  // 🎤 Spracheingabe (Modul 21) — Frage einsprechen. Spiegelt Modul 22
  // onVoiceClick, fail-soft. Fremdnutzer-sicher: ohne Modul 21 / ohne
  // Browser-Unterstützung bleibt das Textfeld voll nutzbar.
  function onVoiceClick() {
    var speech = global.SbkimSpeech;
    if (!speech || typeof speech.pickEngine !== "function") {
      setVoiceHint(T("🎤 Spracheingabe (Modul 21) nicht geladen — bitte tippen."));
      return;
    }
    var engine;
    try { engine = speech.pickEngine(cfg.euOnly ? "bindend" : "frei"); }
    catch (e) { setVoiceHint(speech.speechErrorHint ? speech.speechErrorHint(e) : T("🎤 nicht möglich — bitte tippen.")); return; }
    if (engine === "browser" && typeof speech.isBrowserSupported === "function" && speech.isBrowserSupported()) {
      var lang = voiceLang();
      var label = (typeof speech.languageLabel === "function") ? speech.languageLabel(lang) : lang;
      applyAskDirection();
      try {
        activeRecognizer = speech.makeBrowserRecognizer({
          lang: lang,
          onResult: function (t) {
            if (askInputEl) { askInputEl.value = t; }
            /* Der STILLE Fehlschlag (Klaus' Sichttest 2026-08-11): Paschtu kam
             * als „Salaam" in LATEINISCHEN Buchstaben zurück, ganz OHNE Fehler —
             * der Browser hatte stillschweigend etwas anderes gehört. Ein
             * Fehler-Hinweis kann da nicht greifen, weil es keinen Fehler gibt.
             * Also wird die Schrift geprüft. */
            var schief = (typeof speech.scriptMismatchHint === "function")
              ? speech.scriptMismatchHint(t, lang) : null;
            setVoiceHint(schief ? ("🎤 " + schief)
              : ("Erkannt: " + t + T("  — jetzt „🔎 Antwort holen“ drücken.")));
          },
          onError: function (h) { setVoiceHint("🎤 " + h); },
          onEnd: function () { activeRecognizer = null; },
        });
        activeRecognizer.start();
        setVoiceHint(T("🎤 Sprich jetzt deine Frage in ") + label + " …");
      } catch (e) {
        setVoiceHint(speech.speechErrorHint ? speech.speechErrorHint(e) : T("🎤 nicht möglich — bitte tippen."));
      }
      return;
    }
    setVoiceHint(T("🎤 Sprach-Engine braucht einen EU-Schlüssel — bitte tippen."));
  }

  function renderAskSuccess(card, res, text) {
    var q = (typeof text === "string" && text.length) ? text
          : ((askInputEl && askInputEl.value) ? String(askInputEl.value).trim() : "");
    lastAnswer = { card: card, res: res, text: q };
    renderAnswer();
  }

  // Fragen mit EINEM automatischen Nachschlag (Klaus 2026-07-10): bleibt die
  // Antwort aus (Karte evtl. veraltet, Alt-Identität nicht wach), den Raum
  // EINMAL neu lesen, die frischeste Karte desselben Knoten-NAMENS nehmen und
  // nachfragen. Fängt genau den „Visitenkarte veraltet"-Fall ab.
  // A11: bleibt der (beste) Knoten stumm, versuche EINMAL den nächstbesten Knoten
  // aus der nach Frage-Passung sortierten Liste (fallbackCards) — bevor die Frage
  // in den Briefkasten wandert. Findet keinen distinkten Nächsten → A12-Briefkasten.
  function giveUpOrFallback(r, res, card, text, fallbackCards) {
    if (!outEl) return;
    var rest = Array.isArray(fallbackCards) ? fallbackCards : [];
    var next = null, tail = [];
    for (var i = 0; i < rest.length; i++) {
      if (rest[i] && (rest[i].nodeId || "") !== (card.nodeId || "")) { next = rest[i]; tail = rest.slice(i + 1); break; }
    }
    if (next) {
      outEl.textContent = "… " + (card.nodeName || T("Knoten")) + T(" hat nicht geantwortet — ich frage den nächstbesten passenden Knoten (") +
        (next.nodeName || "Knoten") + ") …";
      askWithRetry(r, next, text, true, tail);
      return;
    }
    recordOpenQuestion(res, card, text);   // A12: Frage bleibt „offen"
    var epHint = (card && card.spore && typeof card.spore.endpoint === "string" && /^https?:\/\//i.test(card.spore.endpoint))
      ? T("\nOder hol dir die Antwort selbst: „↗ App öffnen“ in der Karte oben öffnet ") + (card.nodeName || T("den Knoten")) + T(" direkt — dort suchen, ohne zu warten.")
      : "";
    outEl.textContent = "📭 " + (res && res.reason ? res.reason : T("Keine Antwort — der Knoten ist gerade nicht offen/wach.")) +
      T("\nDie Frage bleibt in deinem Briefkasten offen — ich hole die Antwort automatisch beim nächsten Öffnen (oder tippe 📬 Antworten abholen).") + epHint;
  }

  function askWithRetry(r, card, text, allowRetry, fallbackCards) {
    if (outEl) outEl.textContent = T("❓ Frage <") + text + T("> an ") + (card.nodeName || T("Knoten")) + T(" — warte auf Antwort …");
    r.askNode(card, text).then(function (res) {
      if (!outEl) return;
      if (res && res.ok) { renderAskSuccess(card, res, text); return; }
      if (allowRetry && typeof r.discover === "function") {
        outEl.textContent = T("… keine Antwort — Karte evtl. veraltet. Ich lese den Raum neu und frage die frischeste Karte …");
        r.discover().then(function (d) {
          var fresh = null;
          if (d && d.ok && Array.isArray(d.cards)) {
            for (var i = 0; i < d.cards.length; i++) {
              if ((d.cards[i].nodeName || "") === (card.nodeName || "")) { fresh = d.cards[i]; break; }
            }
          }
          if (fresh && fresh.nodeId !== card.nodeId) {
            askWithRetry(r, fresh, text, false, fallbackCards);   // EIN Nachschlag mit frischer ID (Fallbacks weitergereicht)
          } else {
            giveUpOrFallback(r, res, card, text, fallbackCards);  // A11: nächstbester Knoten, sonst Briefkasten
          }
        }).catch(function () {
          if (outEl) outEl.textContent = "✗ " + (res && res.reason ? res.reason : T("Keine Antwort.")) + T("\n(Raum-Neulesen fehlgeschlagen.)");
        });
        return;
      }
      giveUpOrFallback(r, res, card, text, fallbackCards);   // A11: nächstbester Knoten, sonst A12-Briefkasten
    }).catch(function (e) { if (outEl) outEl.textContent = T("✗ Fehler: ") + (e && e.message ? e.message : e); });
  }

  // Bau 23.B — Antwortrecht bewusst an/aus (Default aus, nicht persistiert).
  function onToggleAnswering() {
    var r = rdv();
    if (!r || typeof r.enableAnswering !== "function") { setOut(T("Modul 23 mit Bau 23.B (enableAnswering) nicht geladen.")); return; }
    if (r._meta && r._meta.answering) {
      try { r.disableAnswering(); } catch (_e) {}
      if (answerBtn) answerBtn.textContent = T("💬 Antworten: aus");
      if (outEl) outEl.textContent = T("💬 Antworten ausgeschaltet.");
      return;
    }
    r.enableAnswering().then(function (res) {
      if (res && res.ok) {
        if (answerBtn) answerBtn.textContent = T("💬 Antworten: an");
        if (outEl) outEl.textContent = T("💬 Antworten AN — dein Knoten beantwortet jetzt Fragen anderer Knoten mit den Top-Treffern seiner Bedeutungs-Suche (nur Titel). App-Seite offen lassen (Fenster darf zu).");
      } else {
        if (outEl) outEl.textContent = "✗ " + (res && res.reason ? res.reason : T("Antworten konnte nicht eingeschaltet werden."));
      }
    }).catch(function (e) { if (outEl) outEl.textContent = T("✗ Fehler: ") + (e && e.message ? e.message : e); });
  }

  function onHandshake(card) {
    var r = rdv();
    if (!r) { setOut(T("Modul 23 (SbkimRendezvous) nicht geladen.")); return; }
    if (outEl) outEl.textContent = T("🤝 Handshake an ") + (card.nodeName || T("Knoten")) + T(" (lebende ID, max ~12 s) …");
    r.handshakeCard(card).then(function (res) {
      var oc = res && res.outcome;
      function line(s) { if (outEl) outEl.textContent += "\n" + s; }
      if (oc === "established") {
        line(T("✓ ANDOCK ETABLIERT mit ") + (card.nodeName || "Knoten") + "! 🎉");
        line(T("   Server-loser Live-Cross-Knoten-Handshake — ihr seid verbunden."));
      } else if (oc === "rejected-local") {
        line(T("• Lokal abgelehnt — Bedeutungs-Ähnlichkeit ") + (res.score != null ? Number(res.score).toFixed(4) : "?") + T(" < 0.80 (kein Fehler, zu verschiedene Domänen)."));
      } else if (oc === "rejected") {
        line("• Vom Gegenknoten abgelehnt: " + (res.reason || T("(kein Grund)")));
      } else if (oc === "timeout") {
        line("✗ " + (res.reason || T("Keine Antwort — Knoten offline/nicht wach (Visitenkarte veraltet).")));
      } else {
        line("✗ Fehler: " + (res && res.reason ? res.reason : JSON.stringify(res)));
      }
    }).catch(function (e) { if (outEl) outEl.textContent += T("\n✗ Fehler: ") + (e && e.message ? e.message : e); });
  }

  function show() {
    updateKiSperre();
    /* Panel und Blase teilen sich EINE gemerkte Position — aber das Panel ist
     * rund 420 px breit und die Blase knapp 90. Eine Stelle, an der die Blase
     * gut sitzt, schiebt das Panel zu drei Vierteln aus dem Bild. Genau so
     * entstand der schmale hohe Streifen (gemessen: 120 von 420 px sichtbar).
     * Darum wird hier fuer die BREITE DES PANELS neu geklemmt, erst nachdem
     * es sichtbar ist — vorher hat es keine Masse.
     * Die gemerkte Position bleibt unveraendert: sie gehoert der Blase, und
     * beim Minimieren soll die wieder dort stehen, wo Klaus sie hingezogen hat. */
    if (panelEl) {
      panelEl.style.display = "block";
      var p = loadPos();
      if (p) applyPos(panelEl, clampInts(p.x, p.y, panelEl));
    }
    if (btnEl) btnEl.style.display = "none";      // Panel offen → Blase weg (Flying-Widget)
    refreshStatus();                              // Stufe 0a: Kennung + Speicher-Status frisch
    refreshIdentityBox();                         // Stufe 0b: Sicherungs-/Fächer-Hinweis frisch
    // A12: beim Öffnen automatisch nachlesen; sind neue Antworten da, zeigen.
    recheckMail({ surfaceIfNews: true });
  }
  function hide() {
    if (panelEl) panelEl.style.display = "none";
    if (btnEl) btnEl.style.display = "";          // minimiert → Pille zeigt sich wieder
    /* Eingerastet: nach dem Minimieren wieder an die Leiste — das Fenster
       kann sich verändert haben, während das Panel offen war. */
    try {
      var p = loadPos(), ob = p && obenGueltig(p.oben);
      if (ob && btnEl && !angedockt) setzeOben(ob);
    } catch (_e) {}
  }
  // ✕ — ganz ausblenden (Panel UND Pille). Session-only, NICHT persistiert:
  // ein Neuladen der Seite mountet das Widget wieder. So kann der Nutzer es
  // wegräumen, ohne es dauerhaft zu verlieren (Fremdnutzer-Brille).
  function closeAll() {
    if (panelEl) panelEl.style.display = "none";
    if (btnEl) btnEl.style.display = "none";
  }
  function isOpen() { return !!(panelEl && panelEl.style.display !== "none"); }
  function toggle() { if (isOpen()) hide(); else show(); }

  function applyOpts(opts) {
    if (!opts || typeof opts !== "object") return;
    if (typeof opts.nodeName === "string" && opts.nodeName.length > 0) cfg.nodeName = opts.nodeName;
    if (typeof opts.createIdentity === "function") cfg.createIdentity = opts.createIdentity;
    if (typeof opts.prepareCorpus === "function") cfg.prepareCorpus = opts.prepareCorpus;
    if (typeof opts.dbSuffix === "string" && opts.dbSuffix.length > 0) cfg.dbSuffix = opts.dbSuffix;
    if (typeof opts.corner === "string") cfg.corner = opts.corner;
    if (typeof opts.accent === "string") cfg.accent = opts.accent;
    // EU-Politik (Fremdnutzer-klar): euOnly:true → der KI-Richter bietet NUR
    // EU-Anbieter (z.B. Mistral) an. Default false (freie Anbieter-Wahl).
    if (typeof opts.euOnly === "boolean") cfg.euOnly = opts.euOnly;
    // Sprache: "de" | "en". Ohne Angabe entscheidet <html lang>.
    if (opts.lang === "de" || opts.lang === "en") cfg.lang = opts.lang;
    // A12: Briefkasten-Obergrenze per App/Browser einstellbar (Marktplatz-Muster —
    // jeder entscheidet, wie viel gespeichert wird). Default 20.
    if (typeof opts.mailboxMax === "number" && isFinite(opts.mailboxMax) && opts.mailboxMax >= 1) RDV_MAILBOX_MAX = Math.floor(opts.mailboxMax);
  }

  function init(opts) {
    applyOpts(opts);
    configModule();
    var d = doc();
    if (!d) return Promise.resolve();
    if (d.readyState === "loading") d.addEventListener("DOMContentLoaded", function () { mount(); netzStart(); });
    else { mount(); netzStart(); }
    return Promise.resolve();
  }

  /* Der Vermerk „Letzte Sicherung" gehoert DIESEM Modul: sein Schluessel haengt
     an `cfg.dbSuffix`, und den kennt nur die Konfiguration, die `init` bekommen
     hat. Das Siegel (Modul 16b) sichert ueber DIESELBE Funktion in Modul 02,
     wusste den Schluessel aber nicht — also blieb dort nach einer Sicherung im
     Siegel das alte Datum stehen, und es sah aus, als haette der Nutzer nicht
     gesichert. Eine Auskunft, die in die falsche Richtung zeigt, ist teurer als
     gar keine (Klaus 2026-09-16).
     ⚠ DER SCHLUESSEL WIRD NICHT WEITERGEGEBEN, sondern die HANDLUNG. Gaebe dieses
     Modul den Namen heraus und 16b baute ihn nach, waeren es zwei Stellen, die
     denselben Namen behaupten — und die laufen auseinander.
     ⚠ Und der Vermerk ist ein Vermerk, kein Beweis: er sagt, dass in DIESEM
     Browser einmal eine Sicherung angelegt wurde, nicht dass die Datei noch
     existiert. Genau so steht es auch in der Oberflaeche. */
  function markBackupMade() {
    if (!global.localStorage) return false;
    saveBackupStamp(isoDay());
    refreshIdentityBox();   // faellt von selbst durch, wenn das Panel nicht steht
    return true;
  }

  var api = {
    init: init,
    show: show,
    hide: hide,
    close: closeAll,
    isOpen: isOpen,
    markBackupMade: markBackupMade,
    get _meta() {
      return {
        version: VERSION, mounted: mounted, open: isOpen(), nodeName: cfg.nodeName,
        lang: sprache(), langKeys: Object.keys(TEXTE.en).length,
        hasRendezvous: rdv() !== null, relatedOnly: relatedOnly, euOnly: cfg.euOnly,
        kiRichter: { on: kiOn, provider: kiProvider, hasKey: !!(kiKey && kiKey.length) },
        // Stufe 0b — Sicherungs-/Fächer-Fläche vorhanden + ob in DIESEM Browser
        // schon einmal eine Sicherung angelegt wurde (nur ein Vermerk, kein Beweis,
        // dass die Datei noch existiert — darum steht das auch so in der Oberfläche).
        identity: { box: idBoxEl !== null, canBackup: backupMod() !== null, backupStamp: loadBackupStamp() },
      };
    },
    // Test-Brücke (headless): KI-Richter-Zustand setzen + eine Antwort rendern.
    // Kein Produktiv-Use (Konvention analog Modul 08 _clearOutbox). renderAnswer
    // ist bei KI-an async — der Test wartet einen Tick nach dem hybridMatch-Stub.
    _test: {
      setKi: function (o) { o = o || {}; kiOn = !!o.on; if ("key" in o) kiKey = o.key || ""; if ("provider" in o) kiProvider = o.provider || ""; },
      renderAnswer: function (card, res, text) { renderAskSuccess(card, res, text); return outEl ? outEl.textContent : null; },
      outText: function () { return outEl ? outEl.textContent : null; },
      providers: function () { return kiProviders(); },
      voiceClick: function () { onVoiceClick(); return outEl ? outEl.textContent : null; },
      askValue: function () { return askInputEl ? askInputEl.value : null; },
      setKeyInput: function (v) { kiKey = v || ""; if (kiKeyEl) kiKeyEl.value = kiKey; updateKiKeyLink(); updateKiVaultButtons(); },
      keyLink: function () { return kiKeyLinkEl ? { visible: kiKeyLinkEl.style.display !== "none", href: kiKeyLinkEl.href } : null; },
      toggleKi: function () { onToggleKiRichter(); },
      kiSecretName: function () { return kiSecretName(); },
      saveToVault: function () { return onKiSaveToVault(); },
      unlockFromVault: function () { return onKiUnlockVault(); },
      vaultBtns: function () { return { save: !!(kiSaveBtnEl && kiSaveBtnEl.style.display !== "none"), unlock: !!(kiUnlockBtnEl && kiUnlockBtnEl.style.display !== "none") }; },
      // Stufe 0b — Sicherung/Wiederherstellen/Aufräumen headless prüfbar machen.
      identityState: function () { return readIdentityState(); },
      idHint: function () { return idHintEl ? idHintEl.textContent : null; },
      idFormText: function () { return (idFormEl && idFormEl.style.display !== "none") ? idFormEl.textContent : null; },
      idFormButtons: function () {
        if (!idFormEl || idFormEl.style.display === "none") return [];
        var out = [], list = idFormEl.getElementsByTagName("button");
        for (var i = 0; i < list.length; i++) out.push(list[i].textContent);
        return out;
      },
      clickIdFormButton: function (label) {
        if (!idFormEl) return false;
        var list = idFormEl.getElementsByTagName("button");
        for (var i = 0; i < list.length; i++) {
          if (list[i].textContent.indexOf(label) !== -1) { list[i].click(); return true; }
        }
        return false;
      },
      idFormInputs: function () {
        if (!idFormEl) return [];
        var out = [], list = idFormEl.getElementsByTagName("input");
        for (var i = 0; i < list.length; i++) out.push(list[i]);
        return out;
      },
      openBackupForm: function () { openBackupForm(); },
      openImportForm: function () { openImportForm(); },
      openCleanupForm: function () { openCleanupForm(); },
      refreshIdentityBox: function () { refreshIdentityBox(); },
      hasIdentityWatch: function () { return _aliveHandler !== null; },
      werkstattVisible: function () { return !!(werkstattRowEl && werkstattRowEl.style.display !== "none"); },
      slotsBtnVisible: function () { return !!(slotsBtnEl && slotsBtnEl.style.display !== "none"); },
      werkstattText: function () { return werkstattRowEl ? werkstattRowEl.textContent : null; },
      clickWerkstatt: function () {
        if (!werkstattRowEl) return false;
        var list = werkstattRowEl.getElementsByTagName("button");
        if (!list.length) return false;
        list[0].click();
        return true;
      },
      connect: function (o) { onConnect(o); },
      netz: {
        lage: function () { return netzLage(); },
        uebernehmen: function (s) { return netzUebernehmen(s); },
        zurueck: function () { return netzZurueck(); },
        link: function (s) { return netzLink(s); },
        ausLink: function (h) { return netzAusLink(h); },
        linkZeigen: function () { return netzLinkZeigen(); },
        meldung: function () { return netMsgEl ? netMsgEl.textContent : null; },
        lageText: function () { return netLageEl ? netLageEl.textContent : null; },
      },
    },
  };

  global.SbkimRendezvousUI = api;

  if (typeof console !== "undefined" && console.info) {
    console.info(T("MODUL 23 UI RENDEZVOUS-KNOPF bereit (öffentlich, app-agnostisch), Funktionen: init/show/hide/isOpen"));
  }
})(typeof window !== "undefined" ? window : globalThis);
