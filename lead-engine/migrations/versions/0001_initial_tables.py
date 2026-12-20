"""Initial tables: leads, outreach_sequences, daily_budget_log, suppressions.

Revision ID: 0001
Revises: 
Create Date: 2026-12-20 14:57:07.255648
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op


revision = '0001'
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table('daily_budget_log',
    sa.Column('day', sa.Date(), nullable=False),
    sa.Column('llm_input_tokens', sa.Integer(), nullable=False),
    sa.Column('llm_output_tokens', sa.Integer(), nullable=False),
    sa.Column('llm_usd', sa.Numeric(precision=10, scale=4), nullable=False),
    sa.Column('emails_sent', sa.Integer(), nullable=False),
    sa.Column('places_calls', sa.Integer(), nullable=False),
    sa.PrimaryKeyConstraint('day')
    )
    op.create_table('leads',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('source', sa.Enum('google_maps', 'rss_trigger', 'inbound', name='leadsource', native_enum=False, length=20), nullable=False),
    sa.Column('business_name', sa.String(length=300), nullable=False),
    sa.Column('category', sa.String(length=200), nullable=True),
    sa.Column('city', sa.String(length=120), nullable=True),
    sa.Column('website_url', sa.String(length=500), nullable=True),
    sa.Column('email', sa.String(length=320), nullable=True),
    sa.Column('phone', sa.String(length=40), nullable=True),
    sa.Column('rating', sa.Float(), nullable=True),
    sa.Column('review_count', sa.Integer(), nullable=True),
    sa.Column('raw_payload_json', sa.JSON(), nullable=True),
    sa.Column('status', sa.Enum('new', 'enriched', 'pending_approval', 'approved', 'sent', 'replied', 'skipped', 'bounced', name='leadstatus', native_enum=False, length=20), nullable=False),
    sa.Column('fit_score', sa.Integer(), nullable=True),
    sa.Column('pain_points_json', sa.JSON(), nullable=True),
    sa.Column('ai_observation', sa.Text(), nullable=True),
    sa.Column('draft_subject', sa.String(length=200), nullable=True),
    sa.Column('draft_body', sa.Text(), nullable=True),
    sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('place_id', sa.String(length=200), nullable=True),
    sa.Column('domain', sa.String(length=253), nullable=True),
    sa.Column('phone_key', sa.String(length=20), nullable=True),
    sa.Column('source_url', sa.String(length=1000), nullable=True),
    sa.Column('signals_json', sa.JSON(), nullable=True),
    sa.Column('enrich_error', sa.Text(), nullable=True),
    sa.Column('digest_sent_at', sa.DateTime(timezone=True), nullable=True),
    sa.PrimaryKeyConstraint('id'),
    sa.UniqueConstraint('place_id'),
    sa.UniqueConstraint('source_url')
    )
    with op.batch_alter_table('leads', schema=None) as batch_op:
        batch_op.create_index(batch_op.f('ix_leads_domain'), ['domain'], unique=False)
        batch_op.create_index(batch_op.f('ix_leads_phone_key'), ['phone_key'], unique=False)
        batch_op.create_index(batch_op.f('ix_leads_status'), ['status'], unique=False)

    op.create_table('suppressions',
    sa.Column('value', sa.String(length=320), nullable=False),
    sa.Column('reason', sa.String(length=40), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
    sa.PrimaryKeyConstraint('value')
    )
    op.create_table('outreach_sequences',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('lead_id', sa.Integer(), nullable=False),
    sa.Column('step_number', sa.Integer(), nullable=False),
    sa.Column('scheduled_for', sa.DateTime(timezone=True), nullable=False),
    sa.Column('sent_at', sa.DateTime(timezone=True), nullable=True),
    sa.Column('status', sa.Enum('scheduled', 'sent', 'cancelled', name='stepstatus', native_enum=False, length=20), nullable=False),
    sa.Column('message_id', sa.String(length=300), nullable=True),
    sa.Column('error', sa.Text(), nullable=True),
    sa.ForeignKeyConstraint(['lead_id'], ['leads.id'], ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id'),
    sa.UniqueConstraint('lead_id', 'step_number')
    )
    with op.batch_alter_table('outreach_sequences', schema=None) as batch_op:
        batch_op.create_index(batch_op.f('ix_outreach_sequences_lead_id'), ['lead_id'], unique=False)
        batch_op.create_index(batch_op.f('ix_outreach_sequences_scheduled_for'), ['scheduled_for'], unique=False)
        batch_op.create_index(batch_op.f('ix_outreach_sequences_status'), ['status'], unique=False)



def downgrade() -> None:
    with op.batch_alter_table('outreach_sequences', schema=None) as batch_op:
        batch_op.drop_index(batch_op.f('ix_outreach_sequences_status'))
        batch_op.drop_index(batch_op.f('ix_outreach_sequences_scheduled_for'))
        batch_op.drop_index(batch_op.f('ix_outreach_sequences_lead_id'))

    op.drop_table('outreach_sequences')
    op.drop_table('suppressions')
    with op.batch_alter_table('leads', schema=None) as batch_op:
        batch_op.drop_index(batch_op.f('ix_leads_status'))
        batch_op.drop_index(batch_op.f('ix_leads_phone_key'))
        batch_op.drop_index(batch_op.f('ix_leads_domain'))

    op.drop_table('leads')
    op.drop_table('daily_budget_log')
