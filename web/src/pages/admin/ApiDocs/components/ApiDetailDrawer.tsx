/*
 * @Description: API 接口详情与安全在线调试抽屉（含参数表、响应示例、cURL 复制与 Try-it-out）
 */

import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import {
  Alert,
  Button,
  Descriptions,
  Drawer,
  Empty,
  Input,
  Popconfirm,
  Space,
  Table,
  Tabs,
  Tag,
  Typography,
  message
} from 'antd';
import { CopyOutlined, SendOutlined } from '@ant-design/icons';
import type { ApiEndpointDoc } from '@/api/services/apiDoc';
import { httpInstance } from '@/api/http';
import { useResponsive } from '@/hooks/useResponsive';
import {
  AUTH_LEVEL_META,
  buildCurlSnippet,
  buildDefaultBodyJson,
  METHOD_COLOR,
  resolveDebugPath
} from '../utils';
import styles from '../index.module.scss';

interface ApiDetailDrawerProps {
  open: boolean;
  doc: ApiEndpointDoc | null;
  onClose: () => void;
}

interface DebugResult {
  status: number;
  durationMs: number;
  requestId: string;
  bodyText: string;
  ok: boolean;
}

const ApiDetailDrawer = ({ open, doc, onClose }: ApiDetailDrawerProps) => {
  const { drawerWidth } = useResponsive();
  const [pathValues, setPathValues] = useState<Record<string, string>>({});
  const [queryValues, setQueryValues] = useState<Record<string, string>>({});
  const [bodyText, setBodyText] = useState('');
  const [sending, setSending] = useState(false);
  const [debugResult, setDebugResult] = useState<DebugResult | null>(null);

  useEffect(() => {
    if (!doc) return;
    const initPath: Record<string, string> = {};
    const initQuery: Record<string, string> = {};
    for (const p of doc.params) {
      if (p.in === 'path') initPath[p.name] = p.example !== undefined ? String(p.example) : '';
      if (p.in === 'query') initQuery[p.name] = p.example !== undefined ? String(p.example) : '';
    }
    setPathValues(initPath);
    setQueryValues(initQuery);
    setBodyText(buildDefaultBodyJson(doc));
    setDebugResult(null);
  }, [doc]);

  const curlText = useMemo(() => (doc ? buildCurlSnippet(doc) : ''), [doc]);
  const responseExampleText = useMemo(() => {
    if (!doc) return '';
    return JSON.stringify(
      {
        code: '200',
        data: doc.responseExample ?? null,
        message: '操作成功',
        requestId: 'example-request-id',
        timestamp: 1766160000000
      },
      null,
      2
    );
  }, [doc]);

  const copyText = useCallback(async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      message.success(`已复制${label}`);
    } catch {
      message.warning('当前环境不支持自动复制，请手动复制');
    }
  }, []);

  const executeDebugRequest = useCallback(async () => {
    if (!doc) return;

    const resolvedPath = resolveDebugPath(doc.path, pathValues);
    if (resolvedPath.includes(':')) {
      message.warning('请先填写所有路径参数');
      return;
    }

    const queryParams: Record<string, string> = {};
    for (const [k, v] of Object.entries(queryValues)) {
      if (v.trim() !== '') queryParams[k] = v.trim();
    }

    let parsedBody: unknown = undefined;
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(doc.method) && bodyText.trim()) {
      try {
        parsedBody = JSON.parse(bodyText);
      } catch {
        message.error('请求体 JSON 格式不正确');
        return;
      }
    }

    setSending(true);
    const start = performance.now();
    try {
      const response = await httpInstance.request({
        url: resolvedPath,
        ...(doc.baseType === 'root' ? { baseURL: '/yolo' } : {}),
        method: doc.method,
        params: Object.keys(queryParams).length > 0 ? queryParams : undefined,
        data: parsedBody,
        validateStatus: () => true
      });
      setDebugResult({
        status: response.status,
        durationMs: Math.round(performance.now() - start),
        requestId: String(response.headers['x-request-id'] || ''),
        bodyText: JSON.stringify(response.data, null, 2),
        ok: response.status >= 200 && response.status < 300
      });
    } catch (err) {
      const msg = axios.isAxiosError(err) ? err.message : String(err);
      setDebugResult({
        status: 0,
        durationMs: Math.round(performance.now() - start),
        requestId: '',
        bodyText: msg,
        ok: false
      });
    } finally {
      setSending(false);
    }
  }, [doc, pathValues, queryValues, bodyText]);

  if (!doc) return null;

  const authMeta = AUTH_LEVEL_META[doc.authLevel];
  const pathParams = doc.params.filter((p) => p.in === 'path');
  const queryParams = doc.params.filter((p) => p.in === 'query');
  const hasBody = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(doc.method);
  const isDestructive = doc.method === 'DELETE';

  const docTab = (
    <div className={styles.drawerBody}>
      <Descriptions bordered size="small" column={{ xs: 1, sm: 2 }}>
        <Descriptions.Item label="接口路径" span={2}>
          <Space size={6} wrap>
            <Tag color={METHOD_COLOR[doc.method]}>{doc.method}</Tag>
            <Typography.Text code>{doc.path}</Typography.Text>
            <Button
              type="text"
              size="small"
              icon={<CopyOutlined />}
              onClick={() => void copyText(doc.path, '路径')}
            />
          </Space>
        </Descriptions.Item>
        <Descriptions.Item label="所属模块">{doc.moduleLabel}</Descriptions.Item>
        <Descriptions.Item label="访问权限">
          <Tag color={authMeta.color}>{authMeta.label}</Tag>
        </Descriptions.Item>
        <Descriptions.Item label="安全治理" span={2}>
          <Space size={6} wrap>
            {doc.auditLogged ? <Tag color="purple">已接入审计日志</Tag> : <Tag>未记录审计</Tag>}
            {doc.rateLimited ? <Tag color="orange">已启用限流</Tag> : <Tag>常规频控</Tag>}
          </Space>
        </Descriptions.Item>
        <Descriptions.Item label="接口说明" span={2}>
          {doc.description || doc.summary}
        </Descriptions.Item>
      </Descriptions>

      <div>
        <div className={styles.sectionHeader}>
          <span>请求参数（{doc.params.length}）</span>
        </div>
        {doc.params.length > 0 ? (
          <Table
            rowKey={(r) => `${r.in}-${r.name}`}
            size="small"
            pagination={false}
            scroll={{ x: 'max-content' }}
            dataSource={doc.params}
            columns={[
              { title: '位置', dataIndex: 'in', width: 72, render: (v: string) => <Tag>{v}</Tag> },
              { title: '参数名', dataIndex: 'name', render: (v: string) => <code>{v}</code> },
              { title: '类型', dataIndex: 'type', width: 90 },
              {
                title: '必填',
                dataIndex: 'required',
                width: 64,
                render: (v: boolean) => (v ? <Tag color="red">是</Tag> : '否')
              },
              { title: '说明', dataIndex: 'description' }
            ]}
          />
        ) : (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="无附加请求参数" />
        )}
      </div>

      {doc.errorCodes.length > 0 && (
        <div>
          <div className={styles.sectionHeader}>
            <span>常见错误码</span>
          </div>
          <Space size={6} wrap>
            {doc.errorCodes.map((code) => (
              <Tag key={code} color="volcano">
                {code}
              </Tag>
            ))}
          </Space>
        </div>
      )}

      <div>
        <div className={styles.sectionHeader}>
          <span>响应示例</span>
          <Button
            size="small"
            icon={<CopyOutlined />}
            onClick={() => void copyText(responseExampleText, '响应示例')}
          >
            复制
          </Button>
        </div>
        <pre className={styles.codeBlock}>{responseExampleText}</pre>
      </div>

      <div>
        <div className={styles.sectionHeader}>
          <span>cURL 调用示例</span>
          <Button
            size="small"
            icon={<CopyOutlined />}
            onClick={() => void copyText(curlText, 'cURL')}
          >
            复制 cURL
          </Button>
        </div>
        <pre className={styles.codeBlock}>{curlText}</pre>
      </div>
    </div>
  );

  const debugTab = (
    <div className={styles.debugForm}>
      <Alert
        type={isDestructive ? 'warning' : 'info'}
        showIcon
        message={
          isDestructive
            ? '危险操作提示：此接口为 DELETE 请求，执行将真实作用于当前连接的环境数据。'
            : '安全调试：自动复用当前登录态（内存 AccessToken + HttpOnly Cookie），仅允许请求站内 API。'
        }
      />

      {pathParams.map((p) => (
        <div key={p.name}>
          <div style={{ marginBottom: 4 }}>
            <strong>Path: {p.name}</strong> {p.required && <Tag color="red">必填</Tag>}
          </div>
          <Input
            value={pathValues[p.name] || ''}
            placeholder={p.description}
            onChange={(e) => setPathValues((prev) => ({ ...prev, [p.name]: e.target.value }))}
          />
        </div>
      ))}

      {queryParams.map((p) => (
        <div key={p.name}>
          <div style={{ marginBottom: 4 }}>
            <strong>Query: {p.name}</strong> {p.required && <Tag color="red">必填</Tag>}
          </div>
          <Input
            value={queryValues[p.name] || ''}
            placeholder={p.description}
            onChange={(e) => setQueryValues((prev) => ({ ...prev, [p.name]: e.target.value }))}
          />
        </div>
      ))}

      {hasBody && (
        <div>
          <div style={{ marginBottom: 4 }}>
            <strong>Body (JSON)</strong>
          </div>
          <Input.TextArea
            rows={7}
            value={bodyText}
            onChange={(e) => setBodyText(e.target.value)}
            style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' }}
          />
        </div>
      )}

      <div>
        {isDestructive ? (
          <Popconfirm
            title="确认发送 DELETE 真实请求？"
            okText="确认发送"
            cancelText="取消"
            onConfirm={() => void executeDebugRequest()}
          >
            <Button type="primary" danger icon={<SendOutlined />} loading={sending}>
              发送请求
            </Button>
          </Popconfirm>
        ) : (
          <Button
            type="primary"
            icon={<SendOutlined />}
            loading={sending}
            onClick={() => void executeDebugRequest()}
          >
            发送请求
          </Button>
        )}
      </div>

      {debugResult && (
        <div>
          <div className={styles.sectionHeader}>
            <div className={styles.debugMeta}>
              <Tag color={debugResult.ok ? 'success' : 'error'}>
                HTTP {debugResult.status || 'ERR'}
              </Tag>
              <Tag>{debugResult.durationMs} ms</Tag>
              {debugResult.requestId && <Tag color="blue">{debugResult.requestId}</Tag>}
            </div>
            <Button
              size="small"
              icon={<CopyOutlined />}
              onClick={() => void copyText(debugResult.bodyText, '响应内容')}
            >
              复制响应
            </Button>
          </div>
          <pre className={styles.codeBlock}>{debugResult.bodyText}</pre>
        </div>
      )}
    </div>
  );

  return (
    <Drawer
      title={doc.summary}
      open={open}
      onClose={onClose}
      width={drawerWidth(760)}
      destroyOnHidden
    >
      <Tabs
        items={[
          { key: 'doc', label: '接口文档', children: docTab },
          { key: 'debug', label: '在线调试 (Try it out)', children: debugTab }
        ]}
      />
    </Drawer>
  );
};

export default memo(ApiDetailDrawer);
