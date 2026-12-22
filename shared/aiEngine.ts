// Shared pure TypeScript engine for local Smart Match and contextual AI demo fallback.
// Zero browser-only or asset imports so it runs safely in both Vite/React and Node.js server.

export type EngineIntent = 'comprar' | 'alugar' | 'vender' | 'anunciar' | 'indefinido';
export type EnginePriority = 'alta' | 'media' | 'baixa';
export type EnginePropertyType =
  | 'Apartamento'
  | 'Casa'
  | 'Cobertura'
  | 'Studio'
  | 'Sala Comercial';

export interface EnginePropertySummary {
  id: string;
  code: string;
  title: string;
  neighborhood: string;
  city: string;
  transaction: 'venda' | 'aluguel';
  price: number;
  area_m2: number;
  bedrooms: number;
  parking_spots: number;
  type: EnginePropertyType;
  availability: 'disponivel' | 'reservado' | 'vendido' | 'alugado';
  near_beach: boolean;
}

export interface EngineMessageSummary {
  sender: 'client' | 'broker' | 'system';
  content: string;
  sent_at: string;
}

export interface EngineAnalysisPayload {
  intent: EngineIntent;
  budget_min: number | null;
  budget_max: number | null;
  desired_neighborhoods: string[];
  desired_city: string | null;
  property_type: EnginePropertyType | null;
  bedrooms: number | null;
  payment_method: string | null;
  timeline: string | null;
  objections: string[];
  missing_info: string[];
  summary: string;
  priority: EnginePriority;
  priority_justification: string;
  next_action: string;
  recommended_property_ids: string[];
  suggested_reply: string;
}

export interface EngineMatchCriteria {
  intent: EngineIntent;
  budget_min: number | null;
  budget_max: number | null;
  desired_neighborhoods: string[];
  property_type: EnginePropertyType | null;
  bedrooms: number | null;
  near_beach?: boolean;
}

export interface EngineMatchOutput<T extends EnginePropertySummary = EnginePropertySummary> {
  property: T;
  score: number;
  reasons: string[];
  gaps: string[];
}

export const SALVADOR_NEIGHBORHOODS = [
  'Barra',
  'Pituba',
  'Rio Vermelho',
  'Ondina',
  'Horto Florestal',
  'Graça',
  'Caminho das Árvores',
  'Itapuã',
  'Stella Maris',
  'Imbuí',
  'Vitória',
  'Costa Azul',
  'Brotas',
  'Jaguaribe',
  'Patamares',
  'Itaigara',
];

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function formatBRL(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  }).format(value);
}

export function matchProperties<T extends EnginePropertySummary>(
  criteria: EngineMatchCriteria,
  properties: T[],
  limit = 5
): EngineMatchOutput<T>[] {
  const availableOnly = properties.filter((p) => p.availability === 'disponivel');
  const wantedTransaction: 'venda' | 'aluguel' | null =
    criteria.intent === 'alugar'
      ? 'aluguel'
      : criteria.intent === 'comprar'
        ? 'venda'
        : null;

  const normalizedWantedNeighborhoods = criteria.desired_neighborhoods.map(normalizeText);

  const scored = availableOnly
    .filter((property) => {
      if (wantedTransaction && property.transaction !== wantedTransaction) {
        return false;
      }
      // Strictly avoid absurdly overpriced options (>20% above stated max budget)
      if (criteria.budget_max && property.price > criteria.budget_max * 1.2) {
        return false;
      }
      return true;
    })
    .map((property) => {
      let points = 0;
      let maxPoints = 0;
      const reasons: string[] = [];
      const gaps: string[] = [];

      // Transaction (always aligned when filtered)
      if (wantedTransaction) {
        maxPoints += 15;
        points += 15;
        reasons.push(
          property.transaction === 'venda' ? 'Disponível para compra' : 'Disponível para locação'
        );
      }

      // Budget alignment
      if (criteria.budget_max || criteria.budget_min) {
        maxPoints += 30;
        const maxBudget = criteria.budget_max ?? Number.POSITIVE_INFINITY;
        const minBudget = criteria.budget_min ?? 0;
        if (property.price >= minBudget && property.price <= maxBudget) {
          points += 30;
          reasons.push(`Dentro do orçamento (${formatBRL(property.price)})`);
        } else if (property.price > maxBudget && property.price <= maxBudget * 1.1) {
          points += 18;
          gaps.push(
            `Valor ${formatBRL(property.price - maxBudget)} acima do teto informado`
          );
        } else if (property.price > maxBudget && property.price <= maxBudget * 1.2) {
          points += 10;
          gaps.push(
            `Acima do orçamento informado (${formatBRL(property.price)})`
          );
        } else if (property.price < minBudget) {
          points += 20;
          reasons.push(`Abaixo da faixa mínima (${formatBRL(property.price)})`);
        }
      }

      // Neighborhood / beach proximity
      if (normalizedWantedNeighborhoods.length > 0) {
        maxPoints += 25;
        const propNeigh = normalizeText(property.neighborhood);
        if (normalizedWantedNeighborhoods.some((n) => propNeigh.includes(n) || n.includes(propNeigh))) {
          points += 25;
          reasons.push(`Localizado em ${property.neighborhood}, bairro desejado`);
        } else if (criteria.near_beach && property.near_beach) {
          points += 16;
          reasons.push(`Região próxima à praia (${property.neighborhood})`);
          gaps.push(`Fora dos bairros citados, mas na faixa litorânea`);
        } else {
          points += 4;
          gaps.push(`Localizado em ${property.neighborhood} (diferente da preferência)`);
        }
      } else if (criteria.near_beach) {
        maxPoints += 25;
        if (property.near_beach) {
          points += 25;
          reasons.push(`Próximo à praia (${property.neighborhood})`);
        } else {
          gaps.push(`Não fica próximo à orla (${property.neighborhood})`);
        }
      }

      // Property type
      if (criteria.property_type) {
        maxPoints += 15;
        if (property.type === criteria.property_type) {
          points += 15;
          reasons.push(`Tipo compatível (${property.type})`);
        } else {
          gaps.push(`Tipo ${property.type} (buscado: ${criteria.property_type})`);
        }
      }

      // Bedrooms
      if (criteria.bedrooms && criteria.bedrooms > 0) {
        maxPoints += 15;
        if (property.bedrooms >= criteria.bedrooms) {
          points += property.bedrooms === criteria.bedrooms ? 15 : 13;
          reasons.push(
            property.bedrooms === criteria.bedrooms
              ? `Exatamente ${property.bedrooms} quartos`
              : `${property.bedrooms} quartos (atende ao mínimo de ${criteria.bedrooms})`
          );
        } else {
          points += 4;
          gaps.push(`Possui ${property.bedrooms} quarto(s), abaixo do desejado (${criteria.bedrooms})`);
        }
      }

      // Default baseline when criteria are broad
      if (maxPoints === 0) {
        maxPoints = 100;
        points = property.near_beach ? 68 : 60;
        reasons.push(`Imóvel disponível em ${property.neighborhood}`);
      }

      const score = Math.min(99, Math.max(20, Math.round((points / maxPoints) * 100)));
      return { property, score, reasons, gaps };
    })
    .filter((item) => item.score >= 45)
    .sort((a, b) => b.score - a.score || a.property.price - b.property.price);

  return scored.slice(0, limit);
}

function parseMoneyValue(raw: string): number | null {
  const cleaned = normalizeText(raw).trim();
  const milMatch = cleaned.match(/(\d+(?:[.,]\d+)?)\s*(?:mil|k)\b/);
  if (milMatch) {
    const num = Number(milMatch[1].replace(',', '.'));
    return Number.isFinite(num) ? Math.round(num * 1000) : null;
  }
  const miMatch = cleaned.match(/(\d+(?:[.,]\d+)?)\s*(?:milhao|milhoes|mi)\b/);
  if (miMatch) {
    const num = Number(miMatch[1].replace(',', '.'));
    return Number.isFinite(num) ? Math.round(num * 1_000_000) : null;
  }
  const digitsMatch = cleaned.match(/r\$\s*([\d.]+(?:,\d{2})?)/);
  if (digitsMatch) {
    const num = Number(digitsMatch[1].replace(/\./g, '').replace(',', '.'));
    return Number.isFinite(num) ? Math.round(num) : null;
  }
  return null;
}

export function runContextualDemoAnalysis(
  leadName: string,
  messages: EngineMessageSummary[],
  properties: EnginePropertySummary[],
  tone: 'consultivo' | 'objetivo' | 'acolhedor' | 'formal' = 'consultivo'
): EngineAnalysisPayload {
  const clientMessages = messages.filter((m) => m.sender === 'client');
  const brokerMessages = messages.filter((m) => m.sender === 'broker');
  const fullClientText = clientMessages.map((m) => m.content).join(' ');
  const normalizedClient = normalizeText(fullClientText);
  const normalizedBroker = normalizeText(brokerMessages.map((m) => m.content).join(' '));

  // Intent detection
  let intent: EngineIntent = 'indefinido';
  if (/\b(alugar|aluguel|locacao|locar)\b/.test(normalizedClient)) {
    intent = 'alugar';
  } else if (/\b(vender meu|quero vender|colocar a venda|avaliar meu)\b/.test(normalizedClient)) {
    intent = 'vender';
  } else if (/\b(anunciar|divulgar meu|captacao)\b/.test(normalizedClient)) {
    intent = 'anunciar';
  } else if (/\b(comprar|compra|procuro|busco|apartamento|casa|cobertura|studio|financiar|fgts|a vista)\b/.test(normalizedClient)) {
    intent = 'comprar';
  }

  // Budget extraction
  let budgetMin: number | null = null;
  let budgetMax: number | null = null;

  const rangeMatch = normalizedClient.match(
    /entre\s+(r\$\s*[\d.,]+(?:\s*(?:mil|milhao|milhoes|mi|k))?|[\d.,]+\s*(?:mil|milhao|milhoes|mi|k))\s+e\s+(r\$\s*[\d.,]+(?:\s*(?:mil|milhao|milhoes|mi|k))?|[\d.,]+\s*(?:mil|milhao|milhoes|mi|k))/
  );
  if (rangeMatch) {
    budgetMin = parseMoneyValue(rangeMatch[1]);
    budgetMax = parseMoneyValue(rangeMatch[2]);
  } else {
    const maxMatch = normalizedClient.match(
      /(?:ate|no maximo|teto de|limite de|orcamento de|valor de|por volta de|faixa de)\s*(r\$\s*[\d.,]+(?:\s*(?:mil|milhao|milhoes|mi|k))?|[\d.,]+\s*(?:mil|milhao|milhoes|mi|k))/
    );
    if (maxMatch) {
      budgetMax = parseMoneyValue(maxMatch[1]);
    } else {
      const genericMoney = normalizedClient.match(
        /r\$\s*[\d.,]+(?:\s*(?:mil|milhao|milhoes|mi|k))?|[\d.,]+\s*(?:mil|milhao|milhoes|mi)\b/
      );
      if (genericMoney) {
        budgetMax = parseMoneyValue(genericMoney[0]);
      }
    }
  }

  // Adjust rent vs sale intent if budget clearly indicates rent
  if (budgetMax && budgetMax <= 15000 && intent === 'comprar' && !/\bcompra|financ/.test(normalizedClient)) {
    intent = 'alugar';
  }

  // Neighborhood extraction
  const desiredNeighborhoods = SALVADOR_NEIGHBORHOODS.filter((n) =>
    normalizedClient.includes(normalizeText(n))
  );

  // Near beach detection
  const nearBeach = /\b(praia|orla|vista mar|beira mar|frente mar)\b/.test(normalizedClient);

  // City detection
  const desiredCity = normalizedClient.includes('salvador')
    ? 'Salvador'
    : normalizedClient.includes('lauro de freitas')
      ? 'Lauro de Freitas'
      : desiredNeighborhoods.length > 0
        ? 'Salvador'
        : null;

  // Property type
  let propertyType: EnginePropertyType | null = null;
  if (/\bcobertura\b/.test(normalizedClient)) propertyType = 'Cobertura';
  else if (/\bstudio|kitnet|loft\b/.test(normalizedClient)) propertyType = 'Studio';
  else if (/\bsala comercial|escritorio|comercial\b/.test(normalizedClient)) propertyType = 'Sala Comercial';
  else if (/\bcasa|sobrado\b/.test(normalizedClient)) propertyType = 'Casa';
  else if (/\bapartamento|apto|ap\b/.test(normalizedClient)) propertyType = 'Apartamento';

  // Bedrooms extraction
  let bedrooms: number | null = null;
  const wordMap: Record<string, number> = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5 };
  const bedNumMatch = normalizedClient.match(/\b([1-5])\s*(?:quarto|quartos|dormitorio|dormitorios|suite|suites)\b/);
  const bedWordMatch = normalizedClient.match(/\b(um|uma|dois|duas|tres|quatro|cinco)\s*(?:quarto|quartos|dormitorio|dormitorios|suite|suites)\b/);
  if (bedNumMatch) bedrooms = Number(bedNumMatch[1]);
  else if (bedWordMatch) bedrooms = wordMap[bedWordMatch[1]] ?? null;

  // Payment method
  let paymentMethod: string | null = null;
  const hasFgts = /\bfgts\b/.test(normalizedClient);
  const hasFinanc = /\bfinanci|caixa|credito imobiliario|banco\b/.test(normalizedClient);
  const hasCash = /\ba vista|avista|recurso proprio|recursos proprios\b/.test(normalizedClient);
  if (hasFinanc && hasFgts) paymentMethod = 'Financiamento + FGTS';
  else if (hasCash && hasFinanc) paymentMethod = 'Entrada à vista + Financiamento';
  else if (hasCash) paymentMethod = 'À vista';
  else if (hasFinanc) paymentMethod = 'Financiamento bancário';
  else if (hasFgts) paymentMethod = 'Uso de FGTS';
  else if (/\bpermuta\b/.test(normalizedClient)) paymentMethod = 'Avalia permuta';
  else if (/\bfiador|seguro fianca|caucao\b/.test(normalizedClient)) {
    paymentMethod = 'Garantia locatícia informada';
  }

  // Timeline
  let timeline: string | null = null;
  if (/\burgente|esse mes|neste mes|imediato|o quanto antes|ja\b/.test(normalizedClient)) {
    timeline = 'Imediato / curto prazo';
  } else if (/\bproximo mes|30 dias|60 dias|ate 2 meses|esse trimestre\b/.test(normalizedClient)) {
    timeline = 'Até 60 dias';
  } else if (/\bsemestre|6 meses|ate o final do ano|fim do ano\b/.test(normalizedClient)) {
    timeline = 'Médio prazo (até 6 meses)';
  } else if (/\bano que vem|pesquisando|sem pressa|so olhando\b/.test(normalizedClient)) {
    timeline = 'Sem urgência / pesquisa inicial';
  }

  // Objections
  const objections: string[] = [];
  if (/\bcondominio.*caro|condominio.*alto|taxa alta\b/.test(normalizedClient)) {
    objections.push('Sensibilidade ao valor do condomínio');
  }
  if (/\bcaro|acima do|passa do|nao cabe|pesado|desconto|negociar valor\b/.test(normalizedClient)) {
    objections.push('Objeção ou sensibilidade a preço');
  }
  if (/\blonge|distancia|transito\b/.test(normalizedClient)) {
    objections.push('Preocupação com localização ou deslocamento');
  }
  if (/\breforma|reformar|antigo|velho\b/.test(normalizedClient)) {
    objections.push('Preferência por imóvel pronto, sem necessidade de reforma');
  }
  if (/\bentrada|juros|taxa|aprovacao\b/.test(normalizedClient)) {
    objections.push('Dúvida sobre condições de pagamento ou financiamento');
  }

  // Missing info (avoiding repeating questions already answered by client or recently asked)
  const missingInfo: string[] = [];
  if (intent === 'indefinido') missingInfo.push('Objetivo (compra, locação ou venda)');
  if (!budgetMax && !budgetMin) missingInfo.push('Faixa de orçamento');
  if (desiredNeighborhoods.length === 0 && !nearBeach) missingInfo.push('Bairros de preferência');
  if (!propertyType) missingInfo.push('Tipo de imóvel');
  if (!bedrooms && propertyType !== 'Sala Comercial' && propertyType !== 'Studio') {
    missingInfo.push('Quantidade mínima de quartos');
  }
  if (intent === 'comprar' && !paymentMethod) missingInfo.push('Forma de pagamento (à vista ou financiamento)');
  if (!timeline) missingInfo.push('Prazo desejado para mudança ou fechamento');

  // Smart Match against available properties ONLY
  const matches =
    intent === 'vender' || intent === 'anunciar'
      ? []
      : matchProperties(
          {
            intent,
            budget_min: budgetMin,
            budget_max: budgetMax,
            desired_neighborhoods: desiredNeighborhoods,
            property_type: propertyType,
            bedrooms,
            near_beach: nearBeach,
          },
          properties,
          3
        );

  // Priority classification strictly based on declared signals
  let priority: EnginePriority = 'baixa';
  const prioritySignals: string[] = [];
  if (budgetMax || budgetMin) prioritySignals.push('orçamento informado');
  if (desiredNeighborhoods.length > 0 || nearBeach) prioritySignals.push('região definida');
  if (bedrooms) prioritySignals.push('configuração de quartos informada');
  if (paymentMethod) prioritySignals.push('forma de pagamento citada');
  if (timeline && !timeline.includes('Sem urgência')) prioritySignals.push('prazo objetivo');
  if (/\bvisita|visitar|conhecer|agendar|horario|sabado|amanha\b/.test(normalizedClient)) {
    prioritySignals.push('interesse explícito em visita');
  }

  if (
    prioritySignals.includes('interesse explícito em visita') ||
    prioritySignals.length >= 3 ||
    (timeline === 'Imediato / curto prazo' && (budgetMax || paymentMethod))
  ) {
    priority = 'alta';
  } else if (prioritySignals.length >= 2 || (intent !== 'indefinido' && (budgetMax || propertyType))) {
    priority = 'media';
  }

  const priorityJustification =
    prioritySignals.length > 0
      ? `Classificação baseada nos dados declarados pelo cliente: ${prioritySignals.join(', ')}.`
      : 'Poucas informações objetivas foram fornecidas até o momento; é necessário qualificar a demanda.';

  // Build concise summary
  const summaryParts: string[] = [];
  if (intent !== 'indefinido') {
    summaryParts.push(
      `Cliente demonstra interesse em ${intent === 'comprar' ? 'compra' : intent === 'alugar' ? 'locação' : intent === 'vender' ? 'venda' : 'anúncio'}`
    );
  } else {
    summaryParts.push('Contato inicial sem objetivo comercial totalmente detalhado');
  }
  if (propertyType) summaryParts.push(`de ${propertyType.toLowerCase()}`);
  if (bedrooms) summaryParts.push(`com ${bedrooms}+ quartos`);
  if (desiredNeighborhoods.length > 0) summaryParts.push(`em ${desiredNeighborhoods.join(', ')}`);
  else if (nearBeach) summaryParts.push('próximo à praia em Salvador');
  if (budgetMax) summaryParts.push(`com teto de ${formatBRL(budgetMax)}`);
  if (paymentMethod) summaryParts.push(`(${paymentMethod})`);
  const summary = `${summaryParts.join(' ')}.`;

  // Recommended next action
  let nextAction = 'Fazer qualificação objetiva dos critérios pendentes antes de enviar opções.';
  if (intent === 'vender' || intent === 'anunciar') {
    nextAction = 'Solicitar endereço, metragem e documentação básica para agendar avaliação de mercado.';
  } else if (/\bvisita|visitar|agendar\b/.test(normalizedClient) && matches.length > 0) {
    nextAction = `Confirmar disponibilidade de horário para visita em ${matches[0].property.title}.`;
  } else if (matches.length > 0 && missingInfo.length > 0) {
    nextAction = `Apresentar ${matches.length} opção(ões) disponível(is) e confirmar ${missingInfo[0].toLowerCase()}.`;
  } else if (matches.length > 0) {
    nextAction = `Enviar ficha resumida de ${matches[0].property.title} e propor agendamento de visita.`;
  } else if (budgetMax && desiredNeighborhoods.length > 0) {
    nextAction = 'Informar ausência de imóveis disponíveis exatos no catálogo atual e validar flexibilidade de bairro ou valor.';
  }

  // Generate natural, non-repetitive reply strictly grounded in verified catalog
  const firstName = leadName.split(' ')[0];
  const alreadyAskedPayment = /financia|a vista|pagamento/.test(normalizedBroker);
  const alreadyAskedNeighborhood = /qual bairro|preferencia por algum bairro/.test(normalizedBroker);

  const greeting =
    tone === 'formal'
      ? `Olá, ${firstName}.`
      : tone === 'acolhedor'
        ? `Olá, ${firstName}! Tudo bem?`
        : tone === 'objetivo'
          ? `Oi, ${firstName}.`
          : `Olá, ${firstName}!`;

  let replyBody = '';
  if (intent === 'vender' || intent === 'anunciar') {
    replyBody =
      'Podemos apoiar você na avaliação e divulgação do seu imóvel em Salvador. Para preparar um atendimento preciso, em qual bairro ele fica e qual a metragem aproximada?';
  } else if (matches.length > 0 && (budgetMax || desiredNeighborhoods.length > 0 || nearBeach)) {
    const topOptions = matches.slice(0, 2);
    const optionsText = topOptions
      .map(
        (m) =>
          `${m.property.title} (${m.property.neighborhood}, ${m.property.bedrooms} quartos, ${formatBRL(m.property.price)})`
      )
      .join(' e ');

    const followUpQuestions: string[] = [];
    if (intent === 'comprar' && !paymentMethod && !alreadyAskedPayment) {
      followUpQuestions.push('Você pretende financiar ou comprar à vista?');
    }
    if (desiredNeighborhoods.length === 0 && !alreadyAskedNeighborhood) {
      followUpQuestions.push('Possui preferência por algum bairro específico?');
    }
    if (followUpQuestions.length === 0) {
      followUpQuestions.push(
        'Alguma dessas opções faz sentido para você? Se quiser, posso organizar uma visita nesta semana.'
      );
    }

    replyBody = `Entendi seu perfil! No nosso catálogo disponível hoje, separei ${
      topOptions.length === 1 ? 'uma opção compatível' : 'duas opções compatíveis'
    }: ${optionsText}. ${followUpQuestions.slice(0, 2).join(' ')}`;
  } else if (intent === 'comprar' || intent === 'alugar') {
    const questions: string[] = [];
    if (!paymentMethod && intent === 'comprar' && !alreadyAskedPayment) {
      questions.push('Você pretende financiar ou comprar à vista?');
    }
    if (desiredNeighborhoods.length === 0 && !alreadyAskedNeighborhood) {
      questions.push('Possui preferência por algum bairro?');
    }
    if (!budgetMax && questions.length < 2) {
      questions.push('Qual faixa de valor você está considerando?');
    }
    if (questions.length === 0) {
      questions.push(
        'No momento não encontrei um imóvel disponível que atenda exatamente a todos esses critérios. Teria flexibilidade de bairro ou faixa de valor para eu ampliar a busca?'
      );
    }
    replyBody = `Entendi! ${questions.slice(0, 2).join(' ')}`;
  } else {
    replyBody =
      'Obrigado pela mensagem! Para indicar opções realmente compatíveis, você busca comprar, alugar ou anunciar um imóvel em Salvador?';
  }

  return {
    intent,
    budget_min: budgetMin,
    budget_max: budgetMax,
    desired_neighborhoods: desiredNeighborhoods,
    desired_city: desiredCity,
    property_type: propertyType,
    bedrooms,
    payment_method: paymentMethod,
    timeline,
    objections,
    missing_info: missingInfo,
    summary,
    priority,
    priority_justification: priorityJustification,
    next_action: nextAction,
    recommended_property_ids: matches.map((m) => m.property.id),
    suggested_reply: `${greeting} ${replyBody}`.trim(),
  };
}
