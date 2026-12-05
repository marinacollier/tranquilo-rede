// Confere se a integração do Notion enxerga as bases que o portal lê (Casas, Base e Artistas liberadas em 05/12). Só imprime contagens (log público).
const tok = process.env.NOTION_TOKEN;
if (!tok) { console.log('FALHA sem token do Notion'); process.exit(0); }
const BASES = { Eventos: '84c63e67-7b36-407c-9310-681ebc120393', 'Casas de Shows': '31e83bbf-4e84-8013-b34e-000b5103d685', 'Base de conhecimento': '32d83bbf-4e84-8062-bf81-000b12eb93fb', 'Artistas e bandas': 'ba4e8a02-f73a-4f8d-b055-49e2e495dbd1' };
// Nome da integração dona do token (é o nome da conexão no Notion; nenhum segredo).
const eu = await fetch('https://api.notion.com/v1/users/me', { headers: { Authorization: `Bearer ${tok}`, 'Notion-Version': '2025-09-03' } }).then((r) => r.json()).catch(() => ({}));
console.log(`OK    integração em uso: ${eu.name || 'não identificada'}`);
for (const [nome, id] of Object.entries(BASES)) {
  const r = await fetch(`https://api.notion.com/v1/data_sources/${id}/query`, { method: 'POST', headers: { Authorization: `Bearer ${tok}`, 'Notion-Version': '2025-09-03', 'Content-Type': 'application/json' }, body: JSON.stringify({ page_size: 5 }) });
  const j = await r.json().catch(() => ({}));
  console.log(r.ok ? `OK    ${nome}: acessível (${(j.results || []).length} linhas lidas no teste)` : `FALHA ${nome}: HTTP ${r.status} ${String(j.code || '')}`);
}
