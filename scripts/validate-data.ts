import { readDataset } from '../src/lib/data/load';

const { dataset, issues } = await readDataset();

if (issues.length > 0) {
  console.error(`Found ${issues.length} data issue${issues.length === 1 ? '' : 's'}:\n`);
  for (const issue of issues) {
    console.error(`- ${issue.file}\n  ${issue.message.replace(/\n/g, '\n  ')}\n`);
  }
  process.exit(1);
}

console.log(
  `Data OK: ${dataset.events.length} events across ${dataset.disciplines.length} discipline(s).`,
);
