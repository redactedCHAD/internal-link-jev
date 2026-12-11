import unittest
from unittest.mock import patch, MagicMock
from safe_crawl import normalize, public_addresses, Crawler

class Safety(unittest.TestCase):
    def test_scope_and_protocol(self):
        for url in ['http://example.com', 'https://name:pass@example.com', 'https://example.com:444', 'https://example.com\\@evil.com', 'https://example.com/\r\nx']:
            with self.assertRaises(ValueError):
                normalize(url)
        with self.assertRaises(ValueError):
            normalize('https://other.example/', 'example.com')

    def test_mixed_dns_and_mapped_addresses(self):
        def resolver(*args, **kwargs):
            return [(2,1,6,'',('93.184.216.34',443)),(2,1,6,'',('127.0.0.1',443))]
        with self.assertRaises(ValueError):
            public_addresses('example.com', resolver)
        for ip in ['10.0.0.1','169.254.169.254','192.168.1.1','::1','::ffff:127.0.0.1','100.64.0.1']:
            with self.assertRaises(ValueError):
                public_addresses('example.com',lambda *a,**k:[(2,1,6,'',(ip,443))])

    def test_redirect_cannot_escape_host_or_rebind_dns(self):
        crawler = Crawler('https://example.com/', 2)
        crawler.robot.parse([])
        response = MagicMock(status=302)
        response.getheader.return_value = 'https://example.com/next'
        connection = MagicMock()
        connection.getresponse.return_value = response
        with patch('safe_crawl.public_addresses', side_effect=[['93.184.216.34'], ValueError('Rebound DNS')]), patch('safe_crawl.PinnedHTTPS', return_value=connection) as factory:
            with self.assertRaises(ValueError):
                crawler.raw('https://example.com/')
            self.assertEqual(factory.call_count, 1)
        response.getheader.return_value = 'https://169.254.169.254/latest/meta-data/'
        with patch('safe_crawl.public_addresses', return_value=['93.184.216.34']), patch('safe_crawl.PinnedHTTPS', return_value=connection) as factory:
            with self.assertRaises(ValueError):
                crawler.raw('https://example.com/')
            self.assertEqual(factory.call_count, 1)

if __name__ == '__main__':
    unittest.main()
