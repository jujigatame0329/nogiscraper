import fs from 'fs';

/**
 * Parses match data from table format and converts to CSV
 */
function parseTableData(textData, fighterName) {
  const lines = textData.split('\n').map(line => line.trim()).filter(line => line.length > 0);
  const matches = [];
  
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    
    // Skip header lines
    if (line.includes('Result') || line.includes('Record') || line.includes('Opponent')) {
      continue;
    }
    
    // Parse the line - format appears to be tab or space separated
    // Result, Record, Opponent, Method, Event, Division, Type, Date, Location
    const parts = line.split(/\t+/).filter(p => p.trim().length > 0);
    
    if (parts.length < 4) continue; // Need at least Result, Record, Opponent, Method
    
    const result = parts[0].trim();
    const record = parts[1]?.trim() || '';
    let opponent = parts[2]?.trim() || '';
    let method = parts[3]?.trim() || '';
    let eventName = parts[4]?.trim() || '';
    let weight = parts[5]?.trim() || 'NA';
    const type = parts[6]?.trim() || '';
    let date = parts[7]?.trim() || '';
    const location = parts[8]?.trim() || '';
    
    // Fix cases where event name might be in date field or vice versa
    // If eventName looks like a date, swap them
    if (eventName && eventName.match(/^(January|February|March|April|May|June|July|August|September|October|November|December)/i)) {
      // Event name is actually a date, swap
      const temp = eventName;
      eventName = date || '';
      date = temp;
    }
    
    // If eventName is empty but we have a date-like string in method or elsewhere, try to extract
    if (!eventName && date && !date.match(/^\d{4}$/) && date.match(/\d{4}/)) {
      // Date field might have event info, try to parse
      const dateMatch = date.match(/(\d{4})/);
      if (dateMatch) {
        // Keep the year, but event might be missing
      }
    }
    
    // Clean opponent name (remove country prefix if present)
    opponent = opponent.replace(/^(Brazil|Cambodia|Japan|Russia|United States)\s+/i, '').trim();
    
    // Extract year from date
    let year = '';
    if (date) {
      const yearMatch = date.match(/\d{4}/);
      year = yearMatch ? yearMatch[0] : '';
    }
    
    // If no event name and no year, skip this match (incomplete data)
    if (!eventName && !year) {
      continue;
    }
    
    // Set default event name if missing
    if (!eventName) {
      eventName = 'Unknown Event';
    }
    
    // Normalize method
    if (method.toLowerCase().includes('decision')) {
      if (method.toLowerCase().includes('unanimous')) {
        method = 'Decision · Unanimous';
      } else if (method.toLowerCase().includes('split')) {
        method = 'Decision · Split';
      } else {
        method = 'Decision';
      }
    } else if (method.toLowerCase().includes('rear-naked choke') || method.toLowerCase().includes('rear naked choke')) {
      method = 'Rear Naked Choke';
    } else if (method.toLowerCase().includes('inside heel hook')) {
      method = 'Inside Heel Hook';
    } else if (method.toLowerCase().includes('heel hook')) {
      method = 'Heel Hook';
    } else if (method.toLowerCase().includes('armlock')) {
      method = 'Armlock';
    } else if (method.toLowerCase().includes('armbar')) {
      method = 'Armbar';
    } else if (method.toLowerCase().includes('kneebar')) {
      method = 'Kneebar';
    } else if (method.toLowerCase().includes('toe hold')) {
      method = 'Toe Hold';
    } else if (method.toLowerCase().includes('ankle lock')) {
      method = 'Ankle Lock';
    } else if (method.toLowerCase().includes('doctor stoppage')) {
      method = 'Doctor Stoppage';
    } else if (method.toLowerCase().includes('submission')) {
      // Extract submission type from parentheses if available
      const subMatch = method.match(/\(([^)]+)\)/);
      if (subMatch) {
        const subType = subMatch[1].trim();
        if (subType.includes('rear-naked choke') || subType.includes('rear naked choke')) {
          method = 'Rear Naked Choke';
        } else if (subType.includes('inside heel hook')) {
          method = 'Inside Heel Hook';
        } else if (subType.includes('heel hook')) {
          method = 'Heel Hook';
        } else if (subType.includes('armlock')) {
          method = 'Armlock';
        } else if (subType.includes('armbar')) {
          method = 'Armbar';
        } else if (subType.includes('kneebar')) {
          method = 'Kneebar';
        } else if (subType.includes('toe hold')) {
          method = 'Toe Hold';
        } else if (subType.includes('ankle lock')) {
          method = 'Ankle Lock';
        } else {
          method = subType.charAt(0).toUpperCase() + subType.slice(1);
        }
      } else {
        method = 'Submission';
      }
    } else if (method.toLowerCase().includes('draw')) {
      method = 'Draw · Decision';
    } else if (method.toLowerCase().includes('points')) {
      method = 'Points';
    } else if (method.toLowerCase().includes('ot') || method.toLowerCase().includes('overtime')) {
      method = 'Overtime';
    } else if (method.toLowerCase().includes('fastest escape time')) {
      method = 'Fastest Escape Time';
    }
    
    // Determine winner
    let winner = '';
    if (result.toLowerCase() === 'win') {
      winner = fighterName;
    } else if (result.toLowerCase() === 'loss') {
      winner = opponent;
    } else if (result.toLowerCase() === 'draw') {
      winner = 'Draw';
    } else {
      continue; // Skip unknown results
    }
    
    // Normalize weight (remove minus sign, convert to standard format)
    if (weight && weight !== 'NA') {
      weight = weight.replace(/^−/, '').replace(/\s*lbs?/i, 'LBS').trim();
      if (weight.includes('kg')) {
        weight = weight.toUpperCase();
      }
    } else {
      weight = 'NA';
    }
    
    matches.push({
      player1_name: fighterName,
      player2_name: opponent,
      winner: winner,
      method: method,
      event_name: eventName,
      weight: weight,
      round: '0', // These are superfights, no round structure
      date: year
    });
  }
  
  return matches;
}

/**
 * Formats matches as CSV and writes to file
 */
function writeMatchesToCSV(matches, outputFile) {
  const header = 'player1_name,player2_name,winner,method,event_name,weight,round,date\n';
  
  const rows = matches.map(match => {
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
  console.log(`Parsed ${matches.length} matches`);
}

// Main function
function main() {
  const textData = `Loss	20–11–1	Brazil Mayssa Bastos	Decision (unanimous)	ONE Fight Night 26	−115 lbs	Submission Grappling	December 7, 2024	ThailandBangkok
Loss	20–10–1	Brazil Mayssa Bastos	Decision (unanimous)	ONE Fight Night 24	−115 lbs	Submission Grappling	August 3, 2024	ThailandBangkok
Win	20–9–1	Cambodia Jessa Khan	Decision (unanimous)	ONE Fight Night 14	−115 lbs	Nogi	September 29, 2023	SingaporeKallang
Win	19–9–1	Japan Ayaka Miura	Decision (unanimous)	ONE Fight Night 7	−119 lbs	Nogi	February 24, 2023	ThailandBangkok
Win	18–9–1	Russia Mariia Molchanova	Submission (rear-naked choke)	ONE on Prime Video 4	−115 lbs	Nogi	November 18, 2022	SingaporeKallang
Draw	17–9–1	Japan Mei Yamaguchi	Draw (time expire)	ONE: X	−115 lbs	Nogi	March 26, 2022	SingaporeKallang
Win	17–9	United States Carla Esparza	Doctor stoppage (cut)	Fury Pro Grappling 3	−115 lbs	Nogi	December 30, 2021	United StatesPhiladelphia, PA
Loss	16–9	United States Alexa Yanes	Decision (split)	UFC Fight Pass Invitational	−125 lbs	Nogi	December 16, 2021	United StatesLas Vegas, NV
Win	16–8	United States Cathryn Millares	Decision	Fury Pro Grappling 2	−115 lbs	Nogi	October 29, 2021	United StatesPhiladelphia, PA
Loss	15–8	United States Tammi Musumeci	Submission (armlock)	Who's Number One Championship	–115 lbs	Nogi	September 26, 2021	United StatesAustin, TX
Win	15–7	United States Jessica Crane	Submission (inside heel hook)		
Loss	14–7	United States Grace Gundrum	Decision		September 25, 2021
Win	14–6	United States Sofia Amarante	Submission (rear-naked choke)	Fury Pro Grappling 1	−115 lbs	Nogi	July 2, 2021	United StatesPhiladelphia, PA
Win	13–6	United States Jessica Crane	Submission (kneebar)	WNO: Craig Jones vs Tye Ruotolo	−115 lbs	Nogi	June 18, 2021	United StatesAustin, TX
Loss	12–6	Cambodia Jessa Khan	Decision	WNO: Craig Jones vs Ronaldo Junior	−115 lbs	Nogi	February 26, 2021	United StatesAustin, TX
Win	12–5	United States Roxanne Modafferi	Submission (toe hold)	Sumision Hunter Pro 60	−130 lbs	Nogi	October 25, 2020	United StatesHouston, TX
Loss	11–5	United States Grace Gundrum	Fastest Escape Time	Jiu-Jitsu Over Time: The Featherweights	−115 lbs	Nogi	July 19, 2020	United StatesLos Angeles, CA
Loss	11–4	United States Nicole Sullivan	Submission	2020 IBJJF San Jose Open No Gi	−135.6 lbs	Nogi	February 25, 2020	United StatesSan Jose, CA
Win	11–3	United States Cynthia Calvillo	Submission (ankle lock)	Quintet Ultra	−115 lbs	Nogi	December 12, 2019	United StatesLas Vegas, NV
Win	10–3	United States Jillian DeCoursey	Submission (kneebar)	Rise Invitational 8	−115 lbs	Nogi	October 26, 2019	United StatesWestbury, NY
Win	9–3	United States Brittany Way	OT	2019 SubStars at The Tank 2	−115 lbs	Nogi	July 19, 2019	United StatesMiami, FL
Win	8–3	United States Mariuxi Llaguno	Points	2019 JitzKing Tampa	−125 lbs	Nogi	July 6, 2019	United StatesTampa, FL
Loss	7–3	United States Nicole Sullivan	Submission	2019 ADCC West Coast Trials	–60 kg	Nogi	February 9, 2019	United StatesBurbank, CA
Win	7–2	United States Jessica Buchman	Submission		
Win	6–2	United States Alison Stiegler	Submission		
Loss	5–2	Japan Rikako Yuasa	Fastest Escape Time	EBI 18	–115 lbs	Nogi	December 9, 2018	United StatesAustin, TX
Win	5–1	United States Lilaa Smadja	Submission (armbar)		
Win	4–1	Brazil Bruna Bruns	Submission (heel hook)	Fight 2 Win 81	−115 lbs	Nogi	July 21, 2018	United StatesPhiladelphia, PA
Win	3–1	United States Amanda Krammy	Submission (armbar)	Rise Invitational 3	–125 lbs	Nogi	January 13, 2018	United StatesWestbury, NY
Win	2–1	United States Lauren Braccia	Submission (armbar)		
Win	1–1	United States Lilaa Smadja	OT	2014 Pan Jiu-Jitsu IBJJF Championship	–125 lbs	Nogi	March 12, 2014	United StatesIrvine, CA
Loss	0–1	Japan Rikako Yuasa	OT`;

  const fighterName = process.argv[2] || 'Danielle Kelly';
  const outputFile = process.argv[3] || 'danielle_kelly_all_matches.csv';

  const matches = parseTableData(textData, fighterName);
  writeMatchesToCSV(matches, outputFile);
}

main();

