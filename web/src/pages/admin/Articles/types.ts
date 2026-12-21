import type { UploadFile } from 'antd';
import type { EntityId } from '@/types/app/common';

export interface FormValues {
  title: string;
  summary: string;
  categoryId: EntityId;
  tagIds: EntityId[];
  content: string;
  image: UploadFile[];
}

export type RowData = FormValues & {
  id: EntityId;
};
