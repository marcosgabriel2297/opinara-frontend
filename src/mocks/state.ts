import {
  mockBusiness,
  mockCampaigns,
  mockGoogleConnection,
  mockImportedLocation,
  mockReviews,
  mockInvitationToken,
  mockResetToken,
  mockScanWeeks,
  mockTeam,
  mockLoyaltyMembers,
  mockLoyaltyProgram,
  mockPayments,
} from './fixtures';
import { type LoyaltyEvent, type LoyaltyProgram } from '@/features/loyalty/api/schemas';
import { type Location } from '@/features/locations/api/schemas';
import { type InvitationLookup, type Team } from '@/features/team/api/schemas';

type ConnectionStatus = 'ACTIVE' | 'REVOKED' | 'DISCONNECTED';

interface MockState {
  businesses: (typeof mockBusiness)[];
  /** Pagos del negocio y si está bloqueado por falta de pago (lo pone el admin). */
  billing: { payments: typeof mockPayments; blockedAt: string | null };
  connection: { status: ConnectionStatus; connectedAt: string; lastSyncAt?: string } | null;
  /** Nombres de recurso de Google (`locations/{id}`) ya importados. */
  importedLocationNames: Set<string>;
  /** Sucursales dadas de alta a mano (`POST /locations`), tal como las devuelve la API. */
  manualLocations: Location[];
  reviews: typeof mockReviews;
  /** Lo que devuelve `GET …/reviews/changes`: cambia cada vez que un test reemplaza las reseñas. */
  reviewsChanges: { lastChangeAt: string | null; nextCheckInSeconds: number };
  campaigns: typeof mockCampaigns;
  /** Sucursales que NO tienen link de reseñas en Google. */
  locationsWithoutReviewUrl: Set<string>;
  /** Sucursales importadas pero desactivadas (`isActive: false`). */
  inactiveLocations: Set<string>;
  /** Qué devuelve el próximo `POST /google/sync`. */
  syncOutcome: 'ok' | 'partial' | 'allFailed' | 'truncated';
  /** Respuestas sugeridas: disponibles, sin credenciales en el servidor, o fallando. */
  /** `busy` y `dailyLimit`: el proveedor de IA llegó a su límite por minuto o por día. */
  replySuggestions: 'ok' | 'unavailable' | 'failed' | 'busy' | 'dailyLimit';
  /** Escaneos de las últimas semanas (de la más vieja a la actual), para los gráficos. */
  scanWeeks: number[];
  /** Logos subidos, por slug del negocio. */
  logos: Map<string, Blob>;
  team: Team;
  /** Invitaciones que se pueden abrir con su token. */
  invitations: Map<string, InvitationLookup>;
  /** Links de recuperación que todavía sirven. */
  resetTokens: Set<string>;
  /** Refresh tokens que se revocaron con `/auth/logout`, y cuántas veces se cerró todo. */
  loggedOut: string[];
  loggedOutEverywhere: number;
  /** Tarjeta de sellos: programas, clientes (con su token) y el historial para deshacer. */
  loyalty: {
    programs: LoyaltyProgram[];
    members: (typeof mockLoyaltyMembers)[number][];
    events: (LoyaltyEvent & { memberUrn: string; programUrn: string; undone: boolean; claimedBefore: string[] })[];
  };
}

/** Estado mutable de los mocks: deja que un test (o el browser) recorra un flujo completo. */
export const mockState: MockState = createInitialState();

function createInitialState(): MockState {
  return {
    businesses: [mockBusiness],
    billing: { payments: mockPayments.map((payment) => ({ ...payment })), blockedAt: null },
    connection: { status: mockGoogleConnection.status, connectedAt: mockGoogleConnection.connectedAt },
    importedLocationNames: new Set([mockImportedLocation.googleName]),
    manualLocations: [],
    reviews: mockReviews.map((review) => ({ ...review })),
    reviewsChanges: { lastChangeAt: '2026-10-30T09:00:00.000Z', nextCheckInSeconds: 60 },
    campaigns: mockCampaigns.map((campaign) => ({ ...campaign })),
    locationsWithoutReviewUrl: new Set<string>(),
    inactiveLocations: new Set<string>(),
    syncOutcome: 'ok',
    replySuggestions: 'ok',
    scanWeeks: [...mockScanWeeks],
    logos: new Map(),
    team: { members: mockTeam.members.map((member) => ({ ...member })), invitations: [] },
    invitations: new Map([
      [
        mockInvitationToken,
        {
          status: 'PENDING',
          email: 'nueva@opinara.test',
          role: 'MEMBER',
          businessName: mockBusiness.name,
          invitedByName: 'Dueño de prueba',
          accountExists: false,
        },
      ],
    ]),
    resetTokens: new Set([mockResetToken]),
    loggedOut: [],
    loggedOutEverywhere: 0,
    loyalty: {
      programs: [structuredClone(mockLoyaltyProgram)],
      members: mockLoyaltyMembers.map((member) => ({ ...member })),
      events: [],
    },
  };
}

export function resetMockState(): void {
  Object.assign(mockState, createInitialState());
}

/** Atajos para que cada test arme el escenario que necesita sin tocar la forma del estado. */
export const givenMock = {
  /** Cambia la invitación de prueba (estado, email, si ya hay cuenta). */
  invitation: (changes: Partial<InvitationLookup>) => {
    const current = mockState.invitations.get(mockInvitationToken);
    if (current !== undefined) mockState.invitations.set(mockInvitationToken, { ...current, ...changes });
  },
  /** El negocio de prueba con un logo ya cargado. */
  logo: (image: Blob = new Blob(['logo'], { type: 'image/png' }), updatedAt = '2026-10-01T12:00:00.000Z') => {
    mockState.businesses = mockState.businesses.map((business) =>
      business.urn === mockBusiness.urn ? { ...business, logoUpdatedAt: updatedAt } : business,
    );
    mockState.logos.set(mockBusiness.slug, image);
  },
  noBusinesses: () => {
    mockState.businesses = [];
  },
  businesses: (businesses: (typeof mockBusiness)[]) => {
    mockState.businesses = businesses;
  },
  payments: (payments: typeof mockPayments) => {
    mockState.billing.payments = payments.map((payment) => ({ ...payment }));
  },
  /** Bloquea el negocio de prueba por falta de pago, como lo haría el admin. */
  billingBlocked: () => {
    mockState.billing.blockedAt = '2026-11-28T12:00:00.000Z';
    mockState.businesses = mockState.businesses.map((business) =>
      business.urn === mockBusiness.urn ? { ...business, billingBlocked: true } : business,
    );
  },
  connection: (status: ConnectionStatus | null) => {
    mockState.connection = status === null ? null : { status, connectedAt: mockGoogleConnection.connectedAt };
  },
  noImportedLocations: () => {
    mockState.importedLocationNames = new Set();
  },
  reviews: (reviews: typeof mockReviews) => {
    mockState.reviews = reviews.map((review) => ({ ...review }));
    mockState.reviewsChanges = { ...mockState.reviewsChanges, lastChangeAt: new Date().toISOString() };
  },
  /** Cada cuántos segundos dice el servidor que se vuelva a preguntar. */
  reviewsCheckEvery: (seconds: number) => {
    mockState.reviewsChanges = { ...mockState.reviewsChanges, nextCheckInSeconds: seconds };
  },
  syncOutcome: (outcome: MockState['syncOutcome']) => {
    mockState.syncOutcome = outcome;
  },
  replySuggestions: (outcome: MockState['replySuggestions']) => {
    mockState.replySuggestions = outcome;
  },
  scanWeeks: (weeks: number[]) => {
    mockState.scanWeeks = [...weeks];
  },
  campaigns: (campaigns: typeof mockCampaigns) => {
    mockState.campaigns = campaigns.map((campaign) => ({ ...campaign }));
  },
  locationWithoutReviewUrl: (locationUrn: string) => {
    mockState.locationsWithoutReviewUrl.add(locationUrn);
  },
  locationInactive: (locationUrn: string) => {
    mockState.inactiveLocations.add(locationUrn);
  },
  /** El negocio de prueba sin la tarjeta de sellos en su plan. */
  withoutLoyalty: () => {
    mockState.businesses = mockState.businesses.map((business) => ({
      ...business,
      plan: 'REVIEWS',
      features: ['REVIEWS'],
    }));
  },
  /** El negocio de prueba con el plan de solo fidelización: sin reseñas ni campañas. */
  onlyLoyalty: () => {
    mockState.businesses = mockState.businesses.map((business) => ({
      ...business,
      plan: 'LOYALTY',
      features: ['LOYALTY'],
    }));
  },
  loyaltyPrograms: (programs: LoyaltyProgram[]) => {
    mockState.loyalty.programs = programs.map((program) => structuredClone(program));
  },
  loyaltyMembers: (members: (typeof mockLoyaltyMembers)[number][]) => {
    mockState.loyalty.members = members.map((member) => ({ ...member }));
  },
};
