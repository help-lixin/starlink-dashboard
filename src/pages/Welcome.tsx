/**
 * 工作台（首页）。
 * 旧版 IndexView.vue 为基础首页；图表组件（bar/line/pie）在 Phase 4 接入。
 */
import { PageContainer } from '@ant-design/pro-components';
import { Card, Col, Row, Statistic, Typography } from 'antd';
import React from 'react';

const Welcome: React.FC = () => (
  <PageContainer title={false}>
    <Row gutter={[16, 16]}>
      <Col xs={24} sm={8}>
        <Card>
          <Statistic title="用户总数" value="-" />
        </Card>
      </Col>
      <Col xs={24} sm={8}>
        <Card>
          <Statistic title="在线会话" value="-" />
        </Card>
      </Col>
      <Col xs={24} sm={8}>
        <Card>
          <Statistic title="插件实例" value="-" />
        </Card>
      </Col>
    </Row>
    <Card style={{ marginTop: 16 }}>
      <Typography.Text type="secondary">
        欢迎使用 Starlink Dashboard。图表与统计能力将逐步接入。
      </Typography.Text>
    </Card>
  </PageContainer>
);

export default Welcome;
