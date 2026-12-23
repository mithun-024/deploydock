function handler(event) {
  var release = 'UNPUBLISHED'
  var spa = false
  var request = event.request
  var path = request.uri
  if (release === 'UNPUBLISHED') return {statusCode: 503}
  if (/[%](2e|2f|5c|25)|(^|\/)\.\.?($|\/)|\\/i.test(path)) return {statusCode: 400}
  if (spa && !/\/[^/]*\.[^/]+$/.test(path)) path = '/index.html'
  else if (path.endsWith('/')) path += 'index.html'
  request.uri = '/releases/' + release + path
  return request
}
