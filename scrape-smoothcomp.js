import puppeteer from 'puppeteer';
import fs from 'fs';

/**
 * Extracts match method from smoothcomp result text
 * e.g. "Won by Submission" -> "Submission"
 *      "Lost by Heel Hook" -> "Heel Hook"
 *      "Won by Poäng 0–2" -> "Points: 0-2"
 *      "Won by Diskvalificering" -> "DQ"
 */
function parseMethod(text) {
  const clean = text.replace(/^(Won|Lost) by\s*/i, '').trim();
  if (!clean || clean === '') return 'Unknown';
  // Normalize Swedish/common terms
  if (/po[äa]ng/i.test(clean)) {
    const score = clean.replace(/po[äa]ng\s*/i, '').replace('–', '-').trim();
    return score ? `Points: ${score}` : 'Points';
  }
  if (/diskvalificering/i.test(clean)) return 'DQ';
  if (/walkover/i.test(clean)) return 'Walkover';
  if (/kill/i.test(clean)) return 'Kill';
  return clean;
}

/**
 * Scrapes all pages of a smoothcomp athlete profile
 */
async function scrapeAllPages(page, fighterName) {
  const allMatches = [];

  while (true) {
    // Wait for panels to render
    await new Promise(r => setTimeout(r, 1500));

    const pageMatches = await page.evaluate((fighter) => {
      const results = [];

      // Each event is a .panel.panel-inverted inside the match container
      const panels = document.querySelectorAll('.container.margin-top-xs-32 .panel.panel-inverted');

      panels.forEach(panel => {
        const eventNameEl = panel.querySelector('.panel-heading .panel-title a');
        const eventName = eventNameEl ? eventNameEl.innerText.trim() : 'Unknown Event';

        const dateEl = panel.querySelector('.panel-heading .mute');
        const eventDate = dateEl ? dateEl.innerText.trim() : '';

        // Each division/bracket inside the event
        const brackets = panel.querySelectorAll('.panel-body .margin-bottom-xs-32');
        brackets.forEach(bracket => {
          const bracketTitleEl = bracket.querySelector('h3 a');
          const bracketTitle = bracketTitleEl ? bracketTitleEl.innerText.trim() : '';

          // Extract weight from bracket title e.g. "Men / Adult / Advanced / -83,0 kg"
          const weightMatch = bracketTitle.match(/([\-\+]?\d[\d,\.]*\s*kg)/i);
          const weight = weightMatch ? weightMatch[1].replace(',', '.') : '';

          const matchItems = bracket.querySelectorAll('li');
          matchItems.forEach(li => {
            const isWin = li.querySelector('.label-success') !== null;
            const isLoss = li.querySelector('.label-danger') !== null;
            const isDraw = li.querySelector('.label-default, .label-warning') !== null && !isWin && !isLoss;

            const opponentEl = li.querySelector('.opponent-name');
            const opponent = opponentEl ? opponentEl.innerText.trim() : 'Unknown';

            const methodEl = li.querySelector('span.muted');
            const methodText = methodEl ? methodEl.innerText.trim() : '';

            if (!opponent || opponent === 'Unknown') return;

            results.push({
              opponent,
              isWin,
              isLoss,
              isDraw,
              methodText,
              eventName,
              eventDate,
              weight
            });
          });
        });
      });

      return results;
    }, fighterName);

    // Process raw results into match objects
    for (const r of pageMatches) {
      let winner;
      if (r.isDraw) winner = 'D';
      else if (r.isWin) winner = fighterName;
      else winner = r.opponent;

      const method = r.isWin || r.isLoss ? parseMethod(r.methodText) : 'N/A';

      // Build event_details slug
      const eventDetails = r.eventName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');

      allMatches.push({
        player1_name: fighterName,
        player2_name: r.opponent,
        winner,
        method,
        event_name: r.eventName,
        weight: r.weight || 'Unknown',
        round: '0',
        date: r.eventDate,
        event_details: eventDetails
      });
    }

    console.log(`  Extracted ${pageMatches.length} matches from this page`);

    // Check for a Next button that isn't disabled
    const hasNext = await page.evaluate(() => {
      const nextBtn = document.querySelector('.pagination .next-item a');
      if (!nextBtn) return false;
      const parent = nextBtn.closest('li') || nextBtn.parentElement;
      return !parent.classList.contains('disabled') && !nextBtn.hasAttribute('disabled');
    });

    if (!hasNext) break;

    // Click Next
    console.log('  Clicking next page...');
    await page.evaluate(() => {
      const nextBtn = document.querySelector('.pagination .next-item a, .pagination .next-link-item');
      if (nextBtn) nextBtn.click();
    });

    // Wait for content to reload
    await new Promise(r => setTimeout(r, 2500));
  }

  return allMatches;
}

/**
 * Main scraper
 */
async function scrapeSmoothcompProfile(profileUrl, outputFile) {
  let browser;
  try {
    console.log(`Scraping: ${profileUrl}`);

    browser = await puppeteer.launch({
      headless: 'new',
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-blink-features=AutomationControlled'
      ]
    });

    const page = await browser.newPage();
    await page.setViewport({ width: 1920, height: 1080 });
    await page.setUserAgent(
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
    );

    await page.goto(profileUrl, { waitUntil: 'networkidle2', timeout: 30000 });
    await new Promise(r => setTimeout(r, 4000));

    // Dump HTML for debug
    const debugHtml = await page.content();
    fs.writeFileSync('smoothcomp_debug.html', debugHtml, 'utf8');
    console.log('Saved smoothcomp_debug.html');

    // Wait for Vue to render the profile — look for the h1 inside the profile section
    await page.waitForSelector('#userProfileVue h1', { timeout: 20000 });
    await new Promise(r => setTimeout(r, 2000));

    // Get fighter name
    const fighterName = await page.evaluate(() => {
      const h1 = document.querySelector('#userProfileVue h1');
      return h1 ? h1.innerText.replace(/\s+/g, ' ').trim() : 'Unknown Fighter';
    });
    console.log(`Fighter: ${fighterName}`);

    const matches = await scrapeAllPages(page, fighterName);
    await browser.close();

    if (matches.length === 0) {
      console.log('No matches found.');
      return;
    }

    // Write CSV
    const escapeCSV = (str) => {
      str = str ?? '';
      if (str.includes(',') || str.includes('"') || str.includes('\n')) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const header = 'player1_name,player2_name,winner,method,event_name,weight,round,date,event_details\n';
    const rows = matches.map(m =>
      [m.player1_name, m.player2_name, m.winner, m.method, m.event_name, m.weight, m.round, m.date, m.event_details]
        .map(escapeCSV).join(',')
    );

    fs.writeFileSync(outputFile, header + rows.join('\n'), 'utf8');
    console.log(`\nWrote ${matches.length} matches to ${outputFile}`);

  } catch (err) {
    if (browser) await browser.close();
    console.error('Error:', err.message);
    process.exit(1);
  }
}

const url = process.argv[2] || 'https://smoothcomp.com/sv/profile/1027804?background=transparent&embedView=1&linktargets=inherit';
const output = process.argv[3] || 'smoothcomp_matches.csv';

scrapeSmoothcompProfile(url, output);
