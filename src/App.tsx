/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from 'react';
import { AppointmentModal } from './components/AppointmentModal';
import { Layout } from './components/Layout';
import { LeadModal } from './components/LeadModal';
import { PropertyModal } from './components/PropertyModal';
import { ToastContainer } from './components/ToastContainer';
import { useVeyraStore, VeyraProvider } from './hooks/useVeyraStore';
import { AgendaPage } from './pages/AgendaPage';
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
  const { activePage } = useVeyraStore();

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

  return (
    <>
      <Layout onQuickNewLead={openNewLead}>
        {activePage === 'dashboard' && <DashboardPage />}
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
