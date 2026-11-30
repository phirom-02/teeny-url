import type { RequestHandler } from 'express';
import { currentKey } from '../middleware/auth.ts';
import { getLinkStats } from '../services/clicks.service.ts';
import {
  createLink,
  deleteLink,
  getOwnedLink,
  listLinks,
  toLink,
  updateLink,
} from '../services/links.service.ts';
import {
  CodeParams,
  CreateLinkBody,
  type LinkList,
  ListLinksQuery,
  UpdateLinkBody,
} from '../validations/links.validation.ts';

export const createLinkHandler: RequestHandler = async (req, res) => {
  const body = CreateLinkBody.parse(req.body);
  const row = await createLink(currentKey(req).id, body);
  res.status(201).location(`/api/links/${row.code}`).json(toLink(row));
};

export const listLinksHandler: RequestHandler = async (req, res) => {
  const query = ListLinksQuery.parse(req.query);
  const { rows, total } = await listLinks(currentKey(req).id, query);
  const body: LinkList = {
    data: rows.map(toLink),
    pagination: { limit: query.limit, offset: query.offset, total },
  };
  res.json(body);
};

export const getLinkHandler: RequestHandler = async (req, res) => {
  const { code } = CodeParams.parse(req.params);
  const row = await getOwnedLink(currentKey(req).id, code);
  res.json(toLink(row));
};

export const updateLinkHandler: RequestHandler = async (req, res) => {
  const { code } = CodeParams.parse(req.params);
  const body = UpdateLinkBody.parse(req.body);
  const row = await updateLink(currentKey(req).id, code, body);
  res.json(toLink(row));
};

export const deleteLinkHandler: RequestHandler = async (req, res) => {
  const { code } = CodeParams.parse(req.params);
  await deleteLink(currentKey(req).id, code);
  res.status(204).end();
};

export const getLinkStatsHandler: RequestHandler = async (req, res) => {
  const { code } = CodeParams.parse(req.params);
  const row = await getOwnedLink(currentKey(req).id, code);
  res.json(await getLinkStats(row));
};
