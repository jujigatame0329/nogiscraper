import * as cheerio from 'cheerio';
import puppeteer from 'puppeteer';
import fs from 'fs';

/**
 * Converts round/stage name to number of players involved
 * @param {string} round - The round name (e.g., "F", "SF", "4F", "R1", etc.)
 * @returns {number} Number of players in that round
 */
function roundToPlayerCount(round) {
  const roundUpper = round.toUpperCase().trim();
  
  // Special cases that don't have a bracket structure
  if (roundUpper === 'SPF' || roundUpper === 'RR' || roundUpper === 'RPC' || roundUpper === '3RD') {
    return 0;
  }
  
  // Finals
  if (roundUpper === 'F') {
    return 2;
  }
  
  // Semi-finals
  if (roundUpper === 'SF') {
    return 4;
  }
  
  // Quarter-finals
  if (roundUpper === '4F' || roundUpper === 'QF') {
    return 8;
  }
  
  // Eighth-finals (round of 16)
  if (roundUpper === '8F' || roundUpper === '16F') {
    return 16;
  }
  
  // Round numbers (R1, R2, etc.)
  // Common bracket: R1 = 16, R2 = 8, R3 = 4, R4 = 2
  const roundMatch = roundUpper.match(/^R(\d+)$/);
  if (roundMatch) {
    const roundNum = parseInt(roundMatch[1]);
    // R1 = 16, R2 = 8, R3 = 4, R4 = 2
    // Formula: 2^(5 - roundNum)
    return Math.pow(2, 5 - roundNum);
  }
  
  // If it's a number followed by F (like 16F)
  const numberFMatch = roundUpper.match(/^(\d+)F$/);
  if (numberFMatch) {
    const num = parseInt(numberFMatch[1]);
    return num; // 16F means 16 players in that round
  }
  
  // Default: return 0 if we can't determine
  return 0;
}

/**
 * Scrapes match data from a bjjheroes.com fighter page using Puppeteer
 * @param {string} url - The URL of the fighter page
 * @returns {Promise<Array>} Array of match objects
 */
async function scrapeFighterMatches(url) {
  let browser;
  try {
    console.log(`Fetching data from: ${url}`);
    
    // Launch browser with realistic settings
    browser = await puppeteer.launch({
      headless: true,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-blink-features=AutomationControlled'
      ]
    });

    const page = await browser.newPage();
    
    // Set realistic viewport and user agent
    await page.setViewport({ width: 1920, height: 1080 });
    await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36');
    
    // Navigate to the page
    await page.goto(url, {
      waitUntil: 'networkidle2',
      timeout: 30000
    });

    // Wait for the table to be loaded
    await page.waitForSelector('#DataTables_Table_0', { timeout: 10000 });

    // Get the HTML content
    const html = await page.content();
    await browser.close();

    const $ = cheerio.load(html);
    
    // Extract fighter name from the page (usually in h1 or title)
    const fighterName = $('h1').first().text().trim() || 
                       $('title').text().split('|')[0].trim() ||
                       'Unknown Fighter';

    console.log(`Fighter: ${fighterName}`);

    // Find the table with id DataTables_Table_0
    const table = $('#DataTables_Table_0');
    
    if (table.length === 0) {
      throw new Error('Match table not found on page');
    }

    const matches = [];
    const rows = table.find('tbody tr');

    rows.each((index, row) => {
      const $row = $(row);
      const cells = $row.find('td');

      if (cells.length < 8) return; // Skip if not enough columns

      // Extract data from each column
      // Column order: ID (hidden), Opponent, W/L, Method, Competition, Weight, Stage, Year
      const opponentCell = $(cells[1]);
      const opponentName = opponentCell.find('span').first().text().trim() || 
                          opponentCell.find('a').first().text().trim() ||
                          opponentCell.text().trim();
      
      const wlCell = $(cells[2]);
      const wlText = wlCell.text().trim();
      const isWin = wlText === 'W';
      
      const methodCell = $(cells[3]);
      let method = methodCell.find('a').first().text().trim() || 
                   methodCell.text().trim();
      
      // Normalize method: "Pts: 2x0" -> "Points: 2-0"
      method = method.replace(/Pts:/gi, 'Points:');
      method = method.replace(/(\d+)x(\d+)/g, '$1-$2');
      
      const competition = $(cells[4]).text().trim();
      const weight = $(cells[5]).text().trim();
      const stage = $(cells[6]).text().trim();
      const year = $(cells[7]).text().trim();

      // Convert round to player count
      const playerCount = roundToPlayerCount(stage);

      // Determine winner
      const winner = isWin ? fighterName : opponentName;

      matches.push({
        player1_name: fighterName,
        player2_name: opponentName,
        winner: winner,
        method: method,
        event_name: competition,
        weight: weight,
        round: playerCount.toString(), // Use player count instead of round name
        date: year
      });
    });

    console.log(`Found ${matches.length} matches`);
    return matches;

  } catch (error) {
    if (browser) {
      await browser.close();
    }
    console.error('Error scraping data:', error.message);
    throw error;
  }
}

/**
 * Formats matches as CSV and writes to file
 * @param {Array} matches - Array of match objects
 * @param {string} outputFile - Output file path
 */
function writeMatchesToCSV(matches, outputFile) {
  // CSV header
  const header = 'player1_name,player2_name,winner,method,event_name,weight,round,date\n';
  
  // Format each match as CSV row
  const rows = matches.map(match => {
    // Escape commas and quotes in CSV
    const escapeCSV = (str) => {
      if (str.includes(',') || str.includes('"') || str.includes('\n')) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    return [
      escapeCSV(match.player1_name),
      escapeCSV(match.player2_name),
      escapeCSV(match.winner),
      escapeCSV(match.method),
      escapeCSV(match.event_name),
      escapeCSV(match.weight),
      escapeCSV(match.round),
      escapeCSV(match.date)
    ].join(',');
  });

  const csvContent = header + rows.join('\n');
  fs.writeFileSync(outputFile, csvContent, 'utf8');
  console.log(`Data written to ${outputFile}`);
}

/**
 * Main function
 */
async function main() {
  // Get URL from command line arguments or use default
  const url = process.argv[2] || 'https://www.bjjheroes.com/bjj-fighters/aurelie-le-vern';
  
  // Get output filename from command line or use default
  const outputFile = process.argv[3] || 'matches.csv';

  try {
    const matches = await scrapeFighterMatches(url);
    writeMatchesToCSV(matches, outputFile);
    console.log(`Successfully scraped ${matches.length} matches`);
  } catch (error) {
    console.error('Scraping failed:', error.message);
    process.exit(1);
  }
}

// Run the scraper
main();

