const DEFAULT_GRAPHQL_URL = 'http://localhost:5000/graphql';

export const graphqlEndpoint = import.meta.env.VITE_GRAPHQL_URL?.trim() || DEFAULT_GRAPHQL_URL;

export class GraphQLRequestError extends Error {
  constructor(message, options = {}) {
    super(message);
    this.name = 'GraphQLRequestError';
    this.status = options.status;
    this.code = options.code;
    this.cause = options.cause;
  }
}

export async function graphqlRequest(query, { variables = {}, signal, token } = {}) {
  let response;

  try {
    response = await fetch(graphqlEndpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        // Les lectures du catalogue sont publiques ; les mutations exigent le JWT de l'équipe Market.
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ query, variables }),
      signal,
    });
  } catch (error) {
    if (error.name === 'AbortError') throw error;

    throw new GraphQLRequestError(
      'Impossible de joindre le catalogue GraphQL (vérifiez API Gateway :5000 et Product Service :5002).',
      { cause: error }
    );
  }

  let payload;

  try {
    payload = await response.json();
  } catch (error) {
    throw new GraphQLRequestError(
      'Le Product Service a renvoyé une réponse illisible.',
      { status: response.status, cause: error }
    );
  }

  if (!response.ok || payload.errors?.length) {
    const message = payload.errors?.map((item) => item.message).join(' ') || 'La requête GraphQL a échoué.';
    throw new GraphQLRequestError(message, {
      status: response.status,
      code: payload.errors?.[0]?.extensions?.code,
    });
  }

  if (!payload.data) {
    throw new GraphQLRequestError('La réponse GraphQL ne contient aucune donnée.');
  }

  return payload.data;
}
