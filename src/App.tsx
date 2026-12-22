/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { AppointmentModal } from './components/AppointmentModal';
import { BrandMark } from './components/BrandMark';
import { Layout } from './components/Layout';
import { LeadModal } from './components/LeadModal';
import { PropertyModal } from './components/PropertyModal';
import { SignedOutScreen } from './components/SignedOutScreen';
import { ToastContainer } from './components/ToastContainer';
import { useVeyraStore, VeyraProvider } from './hooks/useVeyraStore';
import { AgendaPage } from './pages/AgendaPage';
import { ChannelsPage } from './pages/ChannelsPage';
import { ClientsPage } from './pages/ClientsPage';
import { DashboardPage } from './pages/DashboardPage';
import { FollowUpsPage } from './pages/FollowUpsPage';
import { FunnelPage } from './pages/FunnelPage';
import { InboxPage } from './pages/InboxPage';
import { PropertiesPage } from './pages/PropertiesPage';
import { SettingsPage } from './pages/SettingsPage';
import { SmartMatchPage } from './pages/SmartMatchPage';
import type { Appointment, Lead, Property } from './types';

function VeyraWorkspace() {
  const {
    activePage,
    isCheckingAuth,
    needsAuth,
    isSigningIn,
    authNotice,
    handleGoogleSignIn,
  } = useVeyraStore();

  const [leadModalOpen, setLeadModalOpen] = useState(false);
  const [editingLead, setEditingLead] = useState<Lead | null>(null);

  const [propertyModalOpen, setPropertyModalOpen] = useState(false);
  const [editingProperty, setEditingProperty] = useState<Property | null>(null);

  const [aptModalOpen, setAptModalOpen] = useState(false);
  const [editingAppointment, setEditingAppointment] = useState<Appointment | null>(null);
  const [aptDefaultLeadId, setAptDefaultLeadId] = useState<string | undefined>(undefined);
  const [aptDefaultPropertyId, setAptDefaultPropertyId] = useState<string | undefined>(undefined);

  const openNewLead = () => {
    setEditingLead(null);
    setLeadModalOpen(true);
  };

  const openEditLead = (lead: Lead) => {
    setEditingLead(lead);
    setLeadModalOpen(true);
  };

  const openNewProperty = () => {
    setEditingProperty(null);
    setPropertyModalOpen(true);
  };

  const openEditProperty = (property: Property) => {
    setEditingProperty(property);
    setPropertyModalOpen(true);
  };

  const openNewAppointment = (leadId?: string, propertyId?: string) => {
    setEditingAppointment(null);
    setAptDefaultLeadId(leadId);
    setAptDefaultPropertyId(propertyId);
    setAptModalOpen(true);
  };

  const openEditAppointment = (apt: Appointment) => {
    setEditingAppointment(apt);
    setAptDefaultLeadId(undefined);
    setAptDefaultPropertyId(undefined);
    setAptModalOpen(true);
  };

  if (isCheckingAuth) {
    return (
      <div className="min-h-screen w-full bg-[#F5F7FA] flex flex-col items-center justify-center gap-4 p-6">
        <BrandMark variant="dark" />
        <div className="flex items-center gap-2 text-sm text-[#475569]">
          <Loader2 className="w-4 h-4 animate-spin text-[#147D8C]" />
          Verificando sessão...
        </div>
      </div>
    );
  }

  if (needsAuth) {
    return (
      <>
        <SignedOutScreen
          onSignIn={handleGoogleSignIn}
          isSigningIn={isSigningIn}
          notice={authNotice}
        />
        <ToastContainer />
      </>
    );
  }

  return (
    <>
      <Layout onQuickNewLead={openNewLead}>
        {activePage === 'dashboard' && <DashboardPage />}
        {activePage === 'channels' && <ChannelsPage />}
        {activePage === 'inbox' && <InboxPage />}
        {activePage === 'clients' && (
          <ClientsPage onOpenNewLead={openNewLead} onEditLead={openEditLead} />
        )}
        {activePage === 'funnel' && <FunnelPage />}
        {activePage === 'properties' && (
          <PropertiesPage
            onOpenNewProperty={openNewProperty}
            onEditProperty={openEditProperty}
            onScheduleVisit={(propertyId) => openNewAppointment(undefined, propertyId)}
          />
        )}
        {activePage === 'smart-match' && (
          <SmartMatchPage
            onScheduleVisit={(leadId, propertyId) => openNewAppointment(leadId, propertyId)}
          />
        )}
        {activePage === 'agenda' && (
          <AgendaPage
            onOpenNewAppointment={() => openNewAppointment()}
            onEditAppointment={openEditAppointment}
          />
        )}
        {activePage === 'follow-ups' && <FollowUpsPage />}
        {activePage === 'settings' && <SettingsPage />}
      </Layout>

      <LeadModal
        open={leadModalOpen}
        onClose={() => setLeadModalOpen(false)}
        editingLead={editingLead}
      />

      <PropertyModal
        open={propertyModalOpen}
        onClose={() => setPropertyModalOpen(false)}
        editingProperty={editingProperty}
      />

      <AppointmentModal
        open={aptModalOpen}
        onClose={() => setAptModalOpen(false)}
        editingAppointment={editingAppointment}
        defaultLeadId={aptDefaultLeadId}
        defaultPropertyId={aptDefaultPropertyId}
      />

      <ToastContainer />
    </>
  );
}

export default function App() {
  return (
    <VeyraProvider>
      <VeyraWorkspace />
    </VeyraProvider>
  );
}
