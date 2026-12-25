// Nur für Tests: lässt die Uhr des Servers auf Zuruf vorlaufen, damit niemand 10 Minuten auf einen abgelaufenen Code warten muss.
const echt = Date.now; let plus = 0; Date.now = () => echt() + plus;
process.on('message', min => { plus += min * 6e4; process.send('ok'); });
process.channel?.unref();
