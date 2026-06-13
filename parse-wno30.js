import fs from 'fs';

/**
 * Parses WNO 30 match results and converts to CSV
 */
function parseWNOResults(textData, eventName, eventDate) {
  const lines = textData.split('\n').map(line => line.trim()).filter(line => line.length > 0);
  const matches = [];
  
  for (const line of lines) {
    // Skip header lines
    if (line.includes('WNO Results') || line.includes('Main Card') || line.includes('Here\'s Who Won')) {
      continue;
    }
    
    // Pattern: "Winner def. Loser via method"
    // Or: "Winner def. Loser via submission type submission"
    const match = line.match(/^(.+?)\s+def\.\s+(.+?)\s+via\s+(.+)$/i);
    
    if (match) {
      const winner = match[1].trim();
      const loser = match[2].trim();
      let method = match[3].trim();
      
      // Normalize method
      method = method.toLowerCase();
      
      // Handle submission types
      if (method.includes('rnc') || method.includes('rear naked choke')) {
        method = 'Rear Naked Choke';
      } else if (method.includes('d\'arce') || method.includes('darce')) {
        method = 'D\'arce Choke';
      } else if (method.includes('armbar')) {
        method = 'Armbar';
      } else if (method.includes('submission')) {
        // Extract the submission type if available
        const subMatch = method.match(/(.+?)\s+submission/);
        if (subMatch) {
          const subType = subMatch[1].trim();
          method = subType.charAt(0).toUpperCase() + subType.slice(1);
        } else {
          method = 'Submission';
        }
      } else if (method.includes('decision')) {
        method = 'Decision';
      } else {
        // Capitalize first letter
        method = method.charAt(0).toUpperCase() + method.slice(1);
      }
      
      matches.push({
        player1_name: winner,
        player2_name: loser,
        winner: winner,
        method: method,
        event_name: eventName,
        weight: 'NA',
        round: '0',
        date: eventDate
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
      const s = String(str || '');
      if (s.includes(',') || s.includes('"') || s.includes('\n')) {
        return `"${s.replace(/"/g, '""')}"`;
      }
      return s;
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
  const textData = `Dante Leon def. Pat Shahgholi via RNC submission

Felipe Costa def. Achilles Rocha via decision

Ryan Aitken def. Michael Sainz via decision

Declan Moody def. Justin Michael via D'arce choke

Devhonte Johnson def. Gutemberg Pereira via decision

Dante Leon def. Felipe Costa via decision

Declan Moody def. Ryan Aitken via decision

Sarah Galvao def. Trinity Pun via armbar submission

Gavin Corbe def. Owen Jones via decision

Declan Moody def. Dante Leon via decision

Matthew Velez def. Xavier Rodela via decision

Andy Voughn def. Sean Kyle via decision

Daniel Cohen def. Kyle O'Hare via decision

Emily Leyva def. Mary Butterfield via armbar submission`;

  const eventName = 'WNO 30';
  const eventDate = '2025'; // October 24, 2025
  const outputFile = process.argv[2] || 'wno30.csv';

  const matches = parseWNOResults(textData, eventName, eventDate);
  
  // Reverse the order of matches (so undercard comes first, then main card)
  matches.reverse();
  
  writeMatchesToCSV(matches, outputFile);
}

main();

