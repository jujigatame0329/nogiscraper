import fs from 'fs';

/**
 * Reads a CSV file and returns array of match objects
 */
function readCSV(filePath) {
  const content = fs.readFileSync(filePath, 'utf8');
  const lines = content.split('\n').filter(line => line.trim().length > 0);
  const matches = [];
  
  // Skip header
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    // Simple CSV parsing (handles quoted fields)
    const fields = [];
    let current = '';
    let inQuotes = false;
    
    for (let j = 0; j < line.length; j++) {
      const char = line[j];
      if (char === '"') {
        if (inQuotes && line[j + 1] === '"') {
          current += '"';
          j++; // Skip next quote
        } else {
          inQuotes = !inQuotes;
        }
      } else if (char === ',' && !inQuotes) {
        fields.push(current);
        current = '';
      } else {
        current += char;
      }
    }
    fields.push(current); // Add last field
    
    if (fields.length >= 8) {
      matches.push({
        player1_name: fields[0],
        player2_name: fields[1],
        winner: fields[2],
        method: fields[3],
        event_name: fields[4],
        weight: fields[5],
        round: fields[6],
        date: fields[7]
      });
    }
  }
  
  return matches;
}

/**
 * Creates a unique key for a match to detect duplicates
 * Uses opponent + date as primary key (same opponent on same date is likely the same match)
 */
function matchKey(match) {
  return `${match.player1_name}|${match.player2_name}|${match.date}`.toLowerCase();
}

/**
 * Scores a match for completeness (higher = more complete)
 */
function matchScore(match) {
  let score = 0;
  if (match.event_name && match.event_name !== 'NA' && match.event_name !== 'Unknown Event') score += 10;
  if (match.weight && match.weight !== 'NA') score += 5;
  if (match.method && match.method !== 'NA') score += 3;
  if (match.date && match.date !== '') score += 2;
  // Prefer entries with proper event names over "Unknown Event"
  if (match.event_name === 'Unknown Event') score -= 5;
  return score;
}

/**
 * Merges two arrays of matches, removing duplicates
 * When duplicates are found, keeps the one with higher completeness score
 */
function mergeMatches(matches1, matches2) {
  const matchMap = new Map();
  
  // Process all matches from both arrays
  const allMatches = [...matches1, ...matches2];
  
  for (const match of allMatches) {
    const key = matchKey(match);
    const existing = matchMap.get(key);
    
    if (!existing) {
      // First time seeing this match
      matchMap.set(key, match);
    } else {
      // Duplicate found - keep the one with higher score
      const existingScore = matchScore(existing);
      const newScore = matchScore(match);
      
      if (newScore > existingScore) {
        matchMap.set(key, match);
      }
      // Otherwise keep the existing one
    }
  }
  
  // Convert map to array
  const merged = Array.from(matchMap.values());
  
  // Sort by date (newest first), then by event name
  merged.sort((a, b) => {
    const dateA = parseInt(a.date) || 0;
    const dateB = parseInt(b.date) || 0;
    if (dateB !== dateA) {
      return dateB - dateA;
    }
    return a.event_name.localeCompare(b.event_name);
  });
  
  return merged;
}

/**
 * Writes matches to CSV file
 */
function writeCSV(matches, outputFile) {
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
  console.log(`Merged ${matches.length} matches written to ${outputFile}`);
}

// Main function
function main() {
  const file1 = process.argv[2] || 'danielle_kelly_matches.csv';
  const file2 = process.argv[3] || 'danielle_kelly_table_matches.csv';
  const output = process.argv[4] || 'danielle_kelly_all_matches.csv';
  
  console.log(`Reading ${file1}...`);
  const matches1 = readCSV(file1);
  console.log(`Found ${matches1.length} matches in ${file1}`);
  
  console.log(`Reading ${file2}...`);
  const matches2 = readCSV(file2);
  console.log(`Found ${matches2.length} matches in ${file2}`);
  
  const merged = mergeMatches(matches1, matches2);
  writeCSV(merged, output);
}

main();

