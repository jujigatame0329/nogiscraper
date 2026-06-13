import fs from 'fs';

/**
 * Parses match data from text format and converts to CSV
 * @param {string} textData - The raw text data
 * @param {string} fighterName - The name of the fighter
 * @returns {Array} Array of match objects
 */
function parseMatchData(textData, fighterName) {
  const lines = textData.split('\n').map(line => line.trim()).filter(line => line.length > 0);
  const matchData = []; // Store incomplete match data
  const matches = [];
  
  let i = 0;
  let pendingMatch = null;
  
  while (i < lines.length) {
    // Check if this line is a result indicator (W, L, D, C)
    const resultMatch = lines[i].match(/^(W|L|D|C)$/);
    if (resultMatch && pendingMatch) {
      // Apply result to pending match
      const result = resultMatch[1];
      pendingMatch.result = result;
      
      // Check if method indicates a draw (method details are more accurate)
      const isDraw = pendingMatch.method.includes('Draw') || pendingMatch.methodDetails?.includes('Draw');
      
      // Determine winner
      if (isDraw) {
        pendingMatch.winner = 'Draw';
      } else if (result === 'W') {
        pendingMatch.winner = fighterName;
      } else if (result === 'L') {
        pendingMatch.winner = pendingMatch.opponentName;
      } else if (result === 'D') {
        pendingMatch.winner = 'Draw';
      } else {
        pendingMatch.winner = 'Cancelled';
      }
      
      // Only add non-cancelled matches
      if (result !== 'C') {
        matches.push({
          player1_name: fighterName,
          player2_name: pendingMatch.opponentName,
          winner: pendingMatch.winner,
          method: pendingMatch.method,
          event_name: pendingMatch.eventName,
          weight: 'NA',
          round: '0',
          date: pendingMatch.year
        });
      }
      
      pendingMatch = null;
      i++;
      continue;
    }
    
    // Check if this line starts with a method (DEC, SUB, TKO, etc.)
    const methodMatch = lines[i].match(/^(DEC|SUB|TKO|KO|NC)$/);
    if (methodMatch) {
      const methodAbbr = methodMatch[1];
      i++; // Move past method
      
      // Opponent name
      if (i >= lines.length) break;
      const opponentName = lines[i];
      i++;
      
      // Skip "Grappling"
      if (i < lines.length && lines[i].toLowerCase().includes('grappling')) {
        i++;
      }
      
      // Method details
      let methodDetails = '';
      if (i < lines.length && !lines[i].match(/^\d{4}$/) && 
          !lines[i].match(/^[A-Z]{2,4}$/) && 
          !lines[i].match(/^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d+/) &&
          !lines[i].match(/^(W|L|D|C)$/)) {
        methodDetails = lines[i];
        i++;
      }
      
      // Event name
      let eventName = '';
      if (i < lines.length && !lines[i].match(/^\d{4}$/) && 
          !lines[i].match(/^[A-Z]{2,4}$/) &&
          !lines[i].match(/^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d+/) &&
          !lines[i].match(/^(W|L|D|C)$/)) {
        eventName = lines[i];
        i++;
      }
      
      // Year
      let year = '';
      if (i < lines.length && lines[i].match(/^\d{4}$/)) {
        year = lines[i];
        i++;
      }
      
      // Date (skip)
      if (i < lines.length && lines[i].match(/^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d+/)) {
        i++;
      }
      
      // Organization (skip, but check if next line is a result)
      let orgSkipped = false;
      if (i < lines.length && lines[i].match(/^[A-Z]{2,4}$/)) {
        // Check if the line after org is a result
        if (i + 1 < lines.length && lines[i + 1].match(/^(W|L|D|C)$/)) {
          // Org line, result is next
          i++;
        } else {
          // Org line, but check if current line could be result
          if (lines[i].match(/^(W|L|D|C)$/)) {
            // This is actually a result, not an org
            orgSkipped = false;
          } else {
            i++;
            orgSkipped = true;
          }
        }
      }
      
      // Format method
      let method = methodAbbr;
      if (methodDetails) {
        if (methodDetails.includes('Decision')) {
          if (methodDetails.includes('Unanimous')) {
            method = 'Decision · Unanimous';
          } else if (methodDetails.includes('Split')) {
            method = 'Decision · Split';
          } else if (methodDetails.includes('Points')) {
            method = 'Decision · Points';
          } else if (methodDetails.includes('Draw')) {
            method = 'Draw · Decision';
          } else {
            method = 'Decision';
          }
        } else if (methodDetails.includes('Rear Naked Choke') || methodDetails.includes('RNC')) {
          method = 'Rear Naked Choke';
        } else if (methodDetails.includes('Armlock')) {
          method = 'Armlock';
        } else if (methodDetails.includes('Inside Heel Hook')) {
          method = 'Inside Heel Hook';
        } else if (methodDetails.includes('Outside Heel Hook')) {
          method = 'Outside Heel Hook';
        } else if (methodDetails.includes('Heel Hook')) {
          method = 'Heel Hook';
        } else if (methodDetails.includes('Kneebar')) {
          method = 'Kneebar';
        } else if (methodDetails.includes('Toe Hold')) {
          method = 'Toe Hold';
        } else if (methodDetails.includes('Ankle Lock')) {
          method = 'Ankle Lock';
        } else if (methodDetails.includes('Doctor Stoppage')) {
          method = 'Doctor Stoppage';
        } else if (methodDetails.includes('Cancelled')) {
          method = 'Cancelled';
        } else {
          // Use first part before · if available
          method = methodDetails.split('·')[0].trim() || methodAbbr;
        }
      }
      
      // Store match data, result will come on next iteration
      pendingMatch = {
        opponentName: opponentName,
        method: method,
        methodDetails: methodDetails, // Store for draw detection
        eventName: eventName,
        year: year
      };
    } else {
      i++;
    }
  }
  
  // Handle last match if no result was found
  if (pendingMatch) {
    // Check if method indicates it was cancelled
    if (pendingMatch.method.includes('Cancelled')) {
      // Skip cancelled matches
    } else {
      // For matches without explicit results, try to infer from method
      // If it's a submission method and fighter name suggests win, or default to loss
      const isSubmission = ['SUB', 'Rear Naked Choke', 'Armlock', 'Heel Hook', 'Kneebar', 'Toe Hold', 'Ankle Lock'].some(s => 
        pendingMatch.method.includes(s)
      );
      // Default to loss if we can't determine
      matches.push({
        player1_name: fighterName,
        player2_name: pendingMatch.opponentName,
        winner: pendingMatch.opponentName, // Default to opponent winning
        method: pendingMatch.method,
        event_name: pendingMatch.eventName,
        weight: 'NA',
        round: '0',
        date: pendingMatch.year
      });
    }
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
  const textData = `DEC
Mayssa Bastos
Grappling
Decision · Unanimous
ONE Fight Night 26
2024
Dec 6
ONE
L
DEC
Mayssa Bastos
Grappling
Decision · Unanimous
ONE Fight Night 24
2024
Aug 2
ONE
W
DEC
Jessa Khan
Grappling
Decision · Unanimous
ONE Fight Night 14
2023
Sep 29
ONE
W
DEC
Ayaka Miura
Grappling
Decision · Unanimous
ONE Fight Night 7
2023
Feb 24
ONE
W
SUB
Mariia Molchanova
Grappling
Rear Naked Choke · 2:15 · R1
ONE Fight Night 4
2022
Nov 18
ONE
D
DEC
Mei Yamaguchi
Grappling
Draw · Decision
ONE Championship
2022
Mar 26
ONE
W
TKO
Carla Esparza
Grappling
Doctor Stoppage (Cut) · 4:26 · R1
Fury Pro Grappling 3
2021
Dec 30
CFFC
C
Rose Namajunas
Grappling
Cancelled Bout
2021
Dec 30
CFFC
L
DEC
Alexa Yanes
Grappling
Decision · Split
UFC Fight Pass Invitational 1
2021
Dec 16
FPI
W
DEC
Cathryn Millares
Grappling
Decision
Fury Pro Grappling 2
2021
Oct 29
CFFC
L
SUB
Tammi Musumeci
Grappling
Armlock
2021 FloGrappling WNO Championship
2021
Sep 26
FG
W
SUB
Jessica Crane
Grappling
Inside Heel Hook
2021 FloGrappling WNO Championship
2021
Sep 26
FG
L
DEC
Grace Gundrum
Grappling
Decision
2021 FloGrappling WNO Championship
2021
Sep 25
FG
W
SUB
Sofia Amarante
Grappling
Rear Naked Choke · 8:57 · R1
Fury Pro Grappling 1
2021
Jul 2
CFFC
W
SUB
Jessica Crane
Grappling
Kneebar
WNO: Craig vs. Ruotolo
2021
Jun 18
FG
L
DEC
Jessa Khan
Grappling
Decision
WNO: Jones vs. Junior
2021
Feb 26
FG
W
SUB
Roxanne Modafferi
Grappling
Toe Hold
Submission Hunter Pro
2020
Oct 25
SHP
L
DEC
Grace Gundrum
Grappling
Decision · Fastest Escape Time
Jiu-Jitsu Over Time
2020
Jul 19
EBI
C
Talita Alencar
Grappling
Cancelled Bout
2020
Jun 14
TCGC
W
SUB
Cynthia Calvillo
Grappling
Ankle Lock · 0:17 · R1
Quintet Ultra
2019
Dec 12
QMMA
C
Pearl Gonzalez
Grappling
Cancelled Bout
2019
Dec 12
QMMA
W
SUB
Jillian DeCoursey
Grappling
Kneebar · 2:55 · R1
Rise Invitational 8
2019
Oct 26
RI
W
DEC
Mariuxi Llaguno
Grappling
Decision · Points
2019 JitzKing Tampa`;

  // Get fighter name from command line or use default
  const fighterName = process.argv[2] || 'Danielle Kelly';
  const outputFile = process.argv[3] || 'danielle_kelly_matches.csv';

  const matches = parseMatchData(textData, fighterName);
  writeMatchesToCSV(matches, outputFile);
}

main();

