// Valide le contrat OpenAPI de la Gateway (structure + schéma OpenAPI 3.1 + références $ref).
// Le paquet @apidevtools/swagger-parser ne fournit pas de commande en ligne : on l'appelle depuis Node.
const path = require('node:path');
const SwaggerParser = require('@apidevtools/swagger-parser');

const contractPath = path.resolve(
  process.argv[2] || path.join(__dirname, '..', 'api-gateway', 'openapi', 'teranga-market.yaml')
);

SwaggerParser.validate(contractPath)
  .then((api) => {
    const pathCount = Object.keys(api.paths || {}).length;
    const operationCount = Object.values(api.paths || {})
      .flatMap((item) => Object.keys(item))
      .filter((key) => ['get', 'post', 'put', 'patch', 'delete'].includes(key)).length;
    const schemes = Object.keys(api.components?.securitySchemes || {});

    console.log(`✓ Contrat valide : ${api.info.title} ${api.info.version} (OpenAPI ${api.openapi})`);
    console.log(`  ${pathCount} chemins, ${operationCount} opérations, sécurité : ${schemes.join(', ') || 'aucune'}`);
  })
  .catch((error) => {
    console.error(`✗ Contrat OpenAPI invalide : ${error.message}`);
    process.exitCode = 1;
  });
