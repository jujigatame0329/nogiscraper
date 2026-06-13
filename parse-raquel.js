import fs from 'fs';

/**
 * Parses match data from text format and converts to CSV
 */
function parseMatchData(textData, fighterName) {
  const lines = textData.split('\n').map(line => line.trim()).filter(line => line.length > 0);
  const matches = [];
  
  let i = 0;
  let pendingMatch = null;
  
  while (i < lines.length) {
    // Check if this line is a result indicator (W, L, D, C, AD)
    const resultMatch = lines[i].match(/^(W|L|D|C|AD)$/);
    if (resultMatch && pendingMatch) {
      // Apply result to pending match
      const result = resultMatch[1];
      pendingMatch.result = result;
      
      // Check if method indicates a draw
      const isDraw = pendingMatch.method.includes('Draw') || pendingMatch.methodDetails?.includes('Draw');
      
      // Determine winner
      if (isDraw) {
        pendingMatch.winner = 'Draw';
      } else if (result === 'W' || result === 'AD') {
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
      let opponentName = lines[i];
      
      // Skip record numbers if present (like "6-6" or "5-1")
      if (opponentName.match(/^\d+-\d+$/)) {
        i++;
        if (i >= lines.length) break;
        opponentName = lines[i];
      }
      
      // Clean opponent name
      opponentName = opponentName.trim();
      i++;
      
      // Skip "Grappling" or other type indicators
      if (i < lines.length && (lines[i].toLowerCase().includes('grappling') || 
          lines[i].toLowerCase().includes('mma') ||
          lines[i].toLowerCase().includes('amateur'))) {
        i++;
      }
      
      // Method details
      let methodDetails = '';
      if (i < lines.length && !lines[i].match(/^\d{4}$/) && 
          !lines[i].match(/^[A-Z]{2,5}$/) && 
          !lines[i].match(/^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d+/) &&
          !lines[i].match(/^(W|L|D|C|AD)$/) &&
          !lines[i].match(/^\d+-\d+$/) &&
          !lines[i].toLowerCase().includes('cancelled bout') &&
          !lines[i].toLowerCase().includes('amateur')) {
        methodDetails = lines[i];
        i++;
      }
      
      // Event name - skip record numbers
      let eventName = '';
      if (i < lines.length && !lines[i].match(/^\d{4}$/) && 
          !lines[i].match(/^[A-Z]{2,5}$/) &&
          !lines[i].match(/^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d+/) &&
          !lines[i].match(/^(W|L|D|C|AD)$/) &&
          !lines[i].match(/^\d+-\d+$/) &&
          !lines[i].toLowerCase().includes('cancelled bout') &&
          !lines[i].toLowerCase().includes('amateur')) {
        eventName = lines[i];
        i++;
      }
      
      // Skip any remaining record numbers
      while (i < lines.length && lines[i].match(/^\d+-\d+$/)) {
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
      
      // Organization (skip)
      if (i < lines.length && lines[i].match(/^[A-Z]{2,5}$/)) {
        i++;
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
          } else if (methodDetails.includes('Referee')) {
            method = 'Decision · Referee';
          } else if (methodDetails.includes('Fastest Escape Time')) {
            method = 'Decision · Fastest Escape Time';
          } else {
            method = 'Decision';
          }
        } else if (methodDetails.includes('Rear Naked Choke') || methodDetails.includes('RNC')) {
          method = 'Rear Naked Choke';
        } else if (methodDetails.includes('Kimura')) {
          method = 'Kimura';
        } else if (methodDetails.includes('Kneebar')) {
          method = 'Kneebar';
        } else if (methodDetails.includes('Guillotine Choke')) {
          method = 'Guillotine Choke';
        } else if (methodDetails.includes('Triangle Choke')) {
          method = 'Triangle Choke';
        } else if (methodDetails.includes('Armbar')) {
          method = 'Armbar';
        } else if (methodDetails.includes('Keylock')) {
          method = 'Keylock';
        } else if (methodDetails.includes('Punches')) {
          method = 'TKO · Punches';
        } else if (methodDetails.includes('Submission')) {
          method = 'Submission';
        } else if (methodDetails.includes('Loss')) {
          method = 'Loss';
        } else if (methodDetails.includes('Win')) {
          method = 'Win';
        } else {
          // Use first part before · if available
          method = methodDetails.split('·')[0].trim() || methodAbbr;
        }
      }
      
      // Store match data, result will come on next iteration
      pendingMatch = {
        opponentName: opponentName,
        method: method,
        methodDetails: methodDetails,
        eventName: eventName,
        year: year
      };
    } else {
      i++;
    }
  }
  
  // Handle last match if no result was found
  if (pendingMatch) {
    if (!pendingMatch.method.includes('Cancelled')) {
      // Default to loss if no result
      matches.push({
        player1_name: fighterName,
        player2_name: pendingMatch.opponentName,
        winner: pendingMatch.opponentName,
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
  const textData = `L

SUB

Aurelie Le Vern

Grappling

Kimura · 3:38 · R1

UFC BJJ 4: Tackett vs. Dorsey

2025

Dec 11

UBJJ

W

SUB

Morgan Black

Grappling

Kneebar · R1

UFC BJJ 2: Tackett vs. Canuto

2025

Jul 31

UBJJ

L

DEC

Ana Carolina Vieira

Grappling

Decision · Unanimous

UFC Fight Pass Invitational 11

2025

May 29

FPI

W

SUB

Michele Oliveira

Grappling

Rear Naked Choke

UFC Fight Pass Invitational 9

2024

Dec 5

FPI

W

SUB

Gabrielle McComb

Grappling

Rear Naked Choke

UFC Fight Pass Invitational 8

2024

Oct 10

FPI

W

DEC

Aislinn O'Connell

Grappling

Decision · Points

UFC Fight Pass Invitational 7

2024

May 15

FPI

AD

W

SUB

Karol Rosa

Grappling

Rear Naked Choke · 5:01 · R1

UFC Fight Pass Invitational 6

2024

Mar 3

FPI

L

DEC

Amanda Loewen

Grappling

Decision · Fastest Escape Time

Submission Underground 24

2021

Jun 27

SUG

W

SUB

Amanda Alequin

Grappling

Triangle Choke

Fight 2 Win 174

2021

Jun 18

FTW

W

SUB

Gillian Robertson

Grappling

Guillotine Choke · 0:30 · R1

Submission Underground 23

2021

May 23

SUG

L

DEC

Vanessa Griffin

Grappling

Decision · Referee

Pan American Championship

2020

Oct 11

IBJJF

C

Ana Carolina Vieira

Grappling

Cancelled Bout

2020

Sep 26

TCGC

L

DEC

Lisa Verzosa

6-6

5-1

Decision · Split

Invicta FC 42

2020

Sep 17

IFC

W

SUB

Gabrielle McComb

Grappling

Guillotine Choke

Kasai Pro 7

2020

Feb 1

KASAI

W

DEC

Jaqueline Amorim

Grappling

Decision · Points

IBJJF World No-Gi Championship

2019

Dec 16

IBJJF

L

SUB

N. Evangelista

Grappling

Submission

2019 ADCC North American Trials

2019

Feb 9

ADCC

W

DEC

Chelsah' Lyons

Grappling

Decision · Points

KASAI Super Series

2019

Feb 2

KASAI

C

Shanna Young

Cancelled Bout

2018

Sep 1

IFC

L

Ana Carolina Vieira

Grappling

Loss

2018 IBJJF World Jiu-Jitsu Championship

2018

Jun 3

IBJJF

L

DEC

Yana Santos

6-5

9-3

Decision · Unanimous

Invicta FC 25

2017

Aug 31

IFC

C

Yana Santos

Cancelled Bout

2017

Jul 15

IFC

W

SUB

Pannie Kianzad

5-5

8-1

Rear Naked Choke · 3:40 · R1

Invicta FC 21

2017

Jan 14

IFC

L

DEC

Colleen Schneider

5-4

9-6

Decision · Split

Invicta FC 15

2016

Jan 16

IFC

C

Irene Aldana

Cancelled Bout

2016

Jan 16

IFC

W

DEC

Ediane Gomes

4-4

10-3

Decision · Unanimous

Invicta FC 12

2015

Apr 24

IFC

W

DEC

Kaitlin Young

3-4

7-8-1

Decision · Unanimous

Invicta FC 9

2014

Nov 1

IFC

C

Tierra Arnold

Cancelled Bout

2014

Sep 26

X1

W

TKO

Priscilla White

2-4

0-1

Win

Destiny MMA

2013

Aug 24

DMMA

L

SUB

Raquel Pennington

2-3

2-1

Loss

Destiny MMA

2012

Sep 8

DMMA

L

SUB

Amanda Nunes

2-2

6-2

Rear Naked Choke · 2:24 · R1

Invicta FC 2

2012

Jul 28

IFC

L

SUB

Sara McMann

2-1

3-0

Keylock · 2:53 · R3

ProElite 1: Arlovski vs Lopez

2011

Aug 28

PE

W

TKO

Nikohl Johnson

1-1

3-3

Punches · 2:06 · R3

X-1 World Events 40

2011

Mar 11

X1

L

SUB

Sarah D'Alelio

1-0

3-0

Armbar · 2:13 · R1

X-1 World Events 36

2010

Sep 11

X1

W

DEC

Jenny Trujillo

0-0

1-1

Decision · Unanimous

X-1 World Events 34

2010

Jun 4

X1

amateur bouts

W

TKO

Lani Fauhiva

1-0

2-0

Punches · 1:03 · R2

X-1 World Events 32

2010

Mar 20

X1

W

SUB

Monica Franco

0-0

0-0

Guillotine Choke · 5:00 · R1

X-1 World Events 29`;

  const fighterName = process.argv[2] || 'Raquel Canuto';
  const outputFile = process.argv[3] || 'raquel_canuto_matches.csv';

  const matches = parseMatchData(textData, fighterName);
  writeMatchesToCSV(matches, outputFile);
}

main();

