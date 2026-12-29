/**
 * 关于页（保留旧版 /about 路由）。
 */

import { ProCard } from '@ant-design/pro-components';
import { Card, Descriptions } from 'antd';
import React from 'react';

const About: React.FC = () => (
  <ProCard>
    <Card bordered={false}>
      <Descriptions title="Starlink Dashboard" column={1}>
        <Descriptions.Item label="版本">7.0.0</Descriptions.Item>
        <Descriptions.Item label="架构">
          UmiJS Max + Ant Design Pro v6 + React 19
        </Descriptions.Item>
        <Descriptions.Item label="说明">
          参照 starlink-claw/apps/webui 架构重构的管理控制台（原 Vue 3 + Element
          Plus 版本见 astro 分支 / tag legacy-vue-final）。
        </Descriptions.Item>
      </Descriptions>
    </Card>
  </ProCard>
);

export default About;
