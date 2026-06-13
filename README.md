# BJJ Heroes Scraper

A Node.js web scraper for extracting match data from bjjheroes.com fighter pages.

## Installation

```bash
npm install
```

## Usage

```bash
node scraper.js [URL] [OUTPUT_FILE]
```

### Examples

```bash
# Scrape default fighter (Aurelie Le Vern) to matches.csv
node scraper.js

# Scrape a specific fighter
node scraper.js https://www.bjjheroes.com/bjj-fighters/dante-leon

# Specify custom output file
node scraper.js https://www.bjjheroes.com/bjj-fighters/dante-leon dante_matches.csv
```

## Output Format

The scraper outputs a CSV file with the following columns:
- `player1_name` - The fighter whose page is being scraped
- `player2_name` - The opponent
- `winner` - The winner's name
- `method` - How the match ended (submission, points, etc.)
- `event_name` - Competition name
- `weight` - Weight class
- `round` - Stage/round of the competition
- `date` - Year of the match

## Example Output

```csv
player1_name,player2_name,winner,method,event_name,weight,round,date
Aurelie Le Vern,Elizabeth Mitrovic,Aurelie Le Vern,Pts: 2x0,Pan American,74KG,R1,2023
Aurelie Le Vern,Maria Malyjasiak,Aurelie Le Vern,Pts: 7x0,Pan American,74KG,4F,2023
```




