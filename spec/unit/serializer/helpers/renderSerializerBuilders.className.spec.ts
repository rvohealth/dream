import DreamApp from '../../../../src/dream-app/index.js'
import ObjectSerializer from '../../../../src/serializer/ObjectSerializer.js'

// a view model is application-authored, so its class `name` may be anything a
// static declares; plain JavaScript and `as any` reach these whatever the types say
class NumberNamedView {
  static name = 5 as unknown as string

  get serializers() {
    return { default: 'ReportSerializer' }
  }
}

class MethodNamedView {
  static name() {
    return 'x'
  }

  get serializers() {
    return { default: 'ReportSerializer' }
  }
}

describe('DreamApp.system.renderSerializerBuilders, describing a view model whose class name is not a string', () => {
  const renderSerializerBuilders = (...args: Parameters<typeof DreamApp.system.renderSerializerBuilders>) =>
    DreamApp.system.renderSerializerBuilders(...args)

  it('describes a view model whose class name is a number as anonymous', () => {
    expect(typeof NumberNamedView.name).toEqual('number')
    const { unrendered } = renderSerializerBuilders({ report: new NumberNamedView() })
    expect(unrendered?.kind).toEqual('a view model')
    expect(unrendered?.className).toEqual('anonymous')
    expect(unrendered?.path).toEqual('report')
  })

  it('describes a view model whose class name is a function as anonymous', () => {
    expect(typeof MethodNamedView.name).toEqual('function')
    const { unrendered } = renderSerializerBuilders({ report: new MethodNamedView() })
    expect(unrendered?.className).toEqual('anonymous')
  })

  it('refuses such a view model in a serializer attribute with the descriptive error', () => {
    const MySerializer = (data: { wrapper: unknown }) =>
      ObjectSerializer(data).attribute('wrapper', { openapi: 'string' })

    expect(() => MySerializer({ wrapper: { report: new NumberNamedView() } }).render()).toThrow(
      'attribute `wrapper`, whose value holds a view model, anonymous, at `report`,'
    )
  })
})
