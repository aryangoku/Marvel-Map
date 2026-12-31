CREATE CONSTRAINT entity_id IF NOT EXISTS FOR (n:Entity) REQUIRE n.id IS UNIQUE;
CREATE CONSTRAINT claim_revision IF NOT EXISTS FOR (n:Claim) REQUIRE (n.logical_id,n.revision) IS UNIQUE;
CREATE INDEX entity_name IF NOT EXISTS FOR (n:Entity) ON (n.normalized_name);
CREATE INDEX event_scope IF NOT EXISTS FOR (n:Event) ON (n.universe_id,n.timeline_id);
CREATE INDEX event_date IF NOT EXISTS FOR (n:Event) ON (n.earliest);
CREATE INDEX claim_scope IF NOT EXISTS FOR (n:Claim) ON (n.universe_id,n.timeline_id,n.predicate);
CREATE INDEX source_lookup IF NOT EXISTS FOR (n:Source) ON (n.url,n.retrieved_at);
